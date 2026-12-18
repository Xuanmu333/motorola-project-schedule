"""Build the one-time, data-free native object template from the blank reference deck."""
import sys
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.etree import ElementTree as ET

a = "http://schemas.openxmlformats.org/drawingml/2006/main"
p = "http://schemas.openxmlformats.org/presentationml/2006/main"
ref, dest = map(Path, sys.argv[1:])

def body(marker):
    return f'<a:bodyPr lIns="0" rIns="0" tIns="0" bIns="0"/><a:lstStyle/><a:p><a:r><a:rPr sz="800"/><a:t>{marker}</a:t></a:r></a:p>'

def shape(i, label, geom, y):
    return f'<p:sp><p:nvSpPr><p:cNvPr id="{i}" name="{label}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="548640" y="{y}"/><a:ext cx="2540000" cy="254000"/></a:xfrm><a:prstGeom prst="{geom}"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="EFF1F3"/></a:solidFill></p:spPr><p:txBody>{body(label)}</p:txBody></p:sp>'

table = f'<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="103" name="Table template"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="548640" y="1397000"/><a:ext cx="2540000" cy="254000"/></p:xfrm><a:graphic><a:graphicData uri="{a}/table"><a:tbl><a:tblPr/><a:tblGrid><a:gridCol w="2540000"/></a:tblGrid><a:tr h="254000"><a:tc><a:txBody>{body("PDC_SYNC_SEED_TABLE_V1")}</a:txBody><a:tcPr marL="0" marR="0" marT="0" marB="0"/></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>'
objects = shape(101,"PDC_SYNC_SEED_TEXT_V1","rect",381000)+shape(102,"PDC_SYNC_SEED_TILE_V1","roundRect",889000)+table
with ZipFile(ref) as source, ZipFile(dest, "w", ZIP_DEFLATED) as output:
    for name in source.namelist():
        data = source.read(name)
        if name == "ppt/slides/slide1.xml":
            root = ET.fromstring(data)
            assert not any(root.findall(".//{"+p+"}"+tag) for tag in ("sp","pic","graphicFrame","grpSp"))
            assert data.count(b"</p:spTree>") == 1
            data = data.replace(b"</p:spTree>", objects.encode()+b"</p:spTree>")
        if name == "docProps/core.xml":
            data = b'<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"/>'
        output.writestr(name, data)
