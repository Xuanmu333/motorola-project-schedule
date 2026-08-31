from __future__ import annotations

from typing import Any, Literal

import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler


MAX_ROWS = 10_000


class DatasetPayload(BaseModel):
    records: list[dict[str, Any]] = Field(min_length=1, max_length=MAX_ROWS)


class ModelPayload(DatasetPayload):
    target: str
    features: list[str] = Field(min_length=1)
    task: Literal["auto", "classification", "regression"] = "auto"


app = FastAPI(
    title="PDC Analytics Service",
    version="0.1.0",
    description="Private data profiling and machine-learning API for PDC Program Management.",
)


def frame_from(records: list[dict[str, Any]]) -> pd.DataFrame:
    frame = pd.DataFrame.from_records(records)
    if frame.empty or not len(frame.columns):
        raise HTTPException(status_code=400, detail="Dataset has no columns")
    return frame


def scalar(value: Any) -> Any:
    if pd.isna(value):
        return None
    if hasattr(value, "item"):
        return value.item()
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "pdc-analytics"}


@app.post("/datasets/preview")
def preview(payload: DatasetPayload) -> dict[str, Any]:
    frame = frame_from(payload.records)
    columns = []
    for name in frame.columns:
        series = frame[name]
        columns.append(
            {
                "name": str(name),
                "type": "number" if pd.api.types.is_numeric_dtype(series) else "text",
                "missing": int(series.isna().sum()),
                "unique": int(series.nunique(dropna=True)),
            }
        )
    return {
        "rows": int(len(frame)),
        "columnCount": int(len(frame.columns)),
        "columns": columns,
        "preview": [
            {str(name): scalar(value) for name, value in row.items()}
            for row in frame.head(20).to_dict(orient="records")
        ],
    }


@app.post("/analysis/descriptive")
def descriptive(payload: DatasetPayload) -> dict[str, Any]:
    frame = frame_from(payload.records)
    fields = []
    for name in frame.columns:
        series = frame[name]
        item: dict[str, Any] = {
            "name": str(name),
            "missing": int(series.isna().sum()),
            "unique": int(series.nunique(dropna=True)),
        }
        if pd.api.types.is_numeric_dtype(series):
            numeric = pd.to_numeric(series, errors="coerce")
            item.update(
                {
                    "type": "number",
                    "mean": scalar(numeric.mean()),
                    "median": scalar(numeric.median()),
                    "min": scalar(numeric.min()),
                    "max": scalar(numeric.max()),
                }
            )
        else:
            counts = series.dropna().astype(str).value_counts().head(5)
            item.update(
                {
                    "type": "text",
                    "topValues": [
                        {"value": str(value), "count": int(count)}
                        for value, count in counts.items()
                    ],
                }
            )
        fields.append(item)
    return {"rows": int(len(frame)), "columns": fields}


@app.post("/models/train")
def train(payload: ModelPayload) -> dict[str, Any]:
    frame = frame_from(payload.records)
    requested = list(dict.fromkeys(payload.features))
    missing = [name for name in [payload.target, *requested] if name not in frame.columns]
    if missing:
        raise HTTPException(status_code=400, detail=f"Unknown columns: {', '.join(missing)}")
    if payload.target in requested:
        raise HTTPException(status_code=400, detail="Target cannot also be a feature")

    model_frame = frame[[*requested, payload.target]].dropna(subset=[payload.target])
    if len(model_frame) < 10:
        raise HTTPException(status_code=400, detail="At least 10 rows with a target value are required")

    target = model_frame[payload.target]
    task = payload.task
    if task == "auto":
        numeric_target = pd.api.types.is_numeric_dtype(target)
        task = "regression" if numeric_target and target.nunique() > 12 else "classification"

    numeric_features = [
        name for name in requested if pd.api.types.is_numeric_dtype(model_frame[name])
    ]
    categorical_features = [name for name in requested if name not in numeric_features]
    transformers = []
    if numeric_features:
        transformers.append(
            (
                "numbers",
                Pipeline(
                    [
                        ("imputer", SimpleImputer(strategy="median")),
                        ("scale", StandardScaler()),
                    ]
                ),
                numeric_features,
            )
        )
    if categorical_features:
        transformers.append(
            (
                "categories",
                Pipeline(
                    [
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("encode", OneHotEncoder(handle_unknown="ignore")),
                    ]
                ),
                categorical_features,
            )
        )

    estimator = (
        RandomForestRegressor(n_estimators=160, random_state=42, n_jobs=-1)
        if task == "regression"
        else RandomForestClassifier(n_estimators=160, random_state=42, n_jobs=-1)
    )
    pipeline = Pipeline(
        [("prepare", ColumnTransformer(transformers=transformers)), ("model", estimator)]
    )
    stratify = target if task == "classification" and target.value_counts().min() >= 2 else None
    x_train, x_test, y_train, y_test = train_test_split(
        model_frame[requested],
        target,
        test_size=0.25,
        random_state=42,
        stratify=stratify,
    )
    pipeline.fit(x_train, y_train)
    predicted = pipeline.predict(x_test)

    if task == "regression":
        metrics = {
            "r2": round(float(r2_score(y_test, predicted)), 4),
            "mae": round(float(mean_absolute_error(y_test, predicted)), 4),
        }
    else:
        metrics = {
            "accuracy": round(float(accuracy_score(y_test, predicted)), 4),
            "f1Weighted": round(float(f1_score(y_test, predicted, average="weighted")), 4),
        }

    return {
        "task": task,
        "target": payload.target,
        "features": requested,
        "trainRows": int(len(x_train)),
        "testRows": int(len(x_test)),
        "metrics": metrics,
        "sample": [scalar(value) for value in predicted[:8]],
    }
