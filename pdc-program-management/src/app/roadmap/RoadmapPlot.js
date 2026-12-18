import createPlot from "react-plotly.js/factory";
import Plotly from "plotly.js/dist/plotly-basic.min.js";

// Roadmap uses bar, scatter and pie; all three are in Plotly's basic distribution.
export default createPlot(Plotly);
