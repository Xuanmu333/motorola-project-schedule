// Shared with the original whole-presentation generator. Keep the target-page
// adapter responsible for the destination, not for interpreting slide formatting.
const PPTX_MIME="application/vnd.openxmlformats-officedocument.presentationml.presentation";

function readProgramSources(selectedProjectId) {
  const raw={};
  const values=(id,ranges)=>Sheets.Spreadsheets.Values.batchGet(id,{ranges,valueRenderOption:"UNFORMATTED_VALUE"}).valueRanges.map(r=>r.values||[]);
  for (const [book,names] of Object.entries(SlideModel.sources)) {
    raw[book]={};
    // Keep the frequently edited long tables in separate responses.
    const large=names.filter(n=>["risk_items","milestones","summary_blocks"].includes(n));
    const other=names.filter(n=>!large.includes(n));
    const batches=values(WEEKLY_CONFIG[book],other);
    other.forEach((n,i)=>{raw[book][n]=batches[i];});
    for(const name of large)raw[book][name]=values(WEEKLY_CONFIG[book],[name])[0];
  }
  if(JSON.stringify(raw.database.database_meta)!==JSON.stringify(values(WEEKLY_CONFIG.database,["database_meta"])[0]))
    throw Error("Source changed during read");
  return SlideModel.loadProjects(raw,selectedProjectId);
}

function packageProgram(parts,page) {
  const patched=parts.map(part=>{
    const name=part.getName();
    if(name!=="ppt/slides/slide1.xml" && name!=="ppt/notesSlides/notesSlide1.xml")return part;
    const xml=part.getDataAsString("UTF-8");
    const text=name==="ppt/slides/slide1.xml"
      ? xml.replace("</p:spTree>",()=>page.elements+"</p:spTree>")
      : xml.replace("<a:t></a:t>",()=>"<a:t>"+SlideModel.escapeXml(page.notes)+"</a:t>");
    return Utilities.newBlob(text,"application/xml",name);
  });
  return Utilities.zip(patched,"program.pptx").setContentType(PPTX_MIME);
}
