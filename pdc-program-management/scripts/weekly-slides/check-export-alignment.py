"""Check the three visible left edges in a Google Slides PPTX export (10-inch reference deck)."""
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile


def check(path, page):
    with ZipFile(path) as deck:
        root = ET.fromstring(deck.read(f"ppt/slides/slide{page}.xml"))
    labels = {}
    table_bottom = None
    lower_sections = {}
    for element in root.findall(".//{*}spTree/*"):
        text = "".join(t.text or "" for t in element.findall(".//{*}t"))
        if text in {"HW Heatmap", "SW Heatmap", "Camera Heatmap"} or text.startswith("Executive Summary"):
            lower_sections[text if text.endswith("Heatmap") else "Executive Summary"] = int(element.find(".//{*}xfrm/{*}off").attrib["y"])
        if text.startswith("Executive Summary"):
            label = "Executive Summary"
        elif text.endswith(" Program Status"):
            label = "Program Status"
        elif element.find(".//{*}tbl") is not None and text.startswith("Milestone"):
            label = "Schedule"
        else:
            continue
        if label in labels:
            raise ValueError(f"Duplicate {label} on the selected slide.")
        pos = element.find(".//{*}xfrm/{*}off")
        labels[label] = int(pos.attrib["x"])
        if label == "Schedule":
            # Slides exports a nominal graphicFrame extent; the table's visible
            # height is the sum of the actual row heights.
            table_bottom = int(pos.attrib["y"]) + sum(int(row.attrib["h"]) for row in element.findall(".//{*}tbl/{*}tr"))
            props, attrs = element.findall(".//{*}tc/{*}tcPr"), ("marL","marR","marT","marB")
        else:
            props, attrs = element.findall("./{*}txBody/{*}bodyPr"), ("lIns","rIns","tIns","bIns")
        if not props or any(prop.get(a) != "0" for prop in props for a in attrs):
            raise ValueError(f"{label}: missing or nonzero padding.")
    if set(labels) != {"Executive Summary","Program Status","Schedule"} or set(labels.values()) != {548640}:
        raise ValueError(f"Expected three left edges at 0.600 inches. Actual EMUs: {labels}")
    for label, top in lower_sections.items():
        if top < table_bottom:
            raise ValueError(f"Schedule overlaps {label} by {(table_bottom-top)/12700:.2f} pt.")
    print("Left edges: 0.600 inches. Four-sided padding: 0. No Schedule overlap with Summary or heatmap headings.")


if __name__ == "__main__":
    check(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 1)
