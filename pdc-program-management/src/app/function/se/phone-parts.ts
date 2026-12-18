// Front-to-back reference callouts, not a bill of materials for a selected benchmark model.
// Exploded stations are illustrative; a shared station denotes parts beside one another.
export const phoneParts = [
  ["display","Display","Display / cover glass","CG GG7i",6.4,.58],
  ["foam","Protection","Drop-ball foam","",5.95,.51],
  ["shield-front","Thermal","Front shielding sheet","",5.53,.45],
  ["graphite","Thermal","Graphite sheet","Graphite",5.06,.40],
  ["vc","Thermal","Vapor chamber","",4.59,.34],
  ["display-psa","Protection","Display PSA","",4.04,.30],
  ["binding","Industrial design","Bonded side-key pieces","Al6013 + PEI/TPEE · glue bonding",3.61,.12],
  ["side-fpc","Mainboard","Side-key FPC","",3.28,.23],
  ["housing","Industrial design","Mid housing","PC + 20% GF (Honour H2120L) + HZH5.5",2.98,.12],
  ["sim","Industrial design","SIM tray","PC + 20% GF (中塑) + SUS304",2.72,.13],
  ["front-bracket","Camera","Front camera bracket","",2.55,.14],
  ["front-cam","Camera","Front camera","",2.23,.13],
  ["ai-key","Industrial design","AI key","",2.34,.12],
  ["ai-fpc","Mainboard","AI-key FPC","",2.05,.11],
  ["main-fpc","Mainboard","Main FPC","",1.82,.09],
  ["receiver","Audio & haptics","Receiver (REC)","",1.65,.14],
  ["mic-top","Audio & haptics","Top microphone (illustrative)","",1.57,.06],
  ["vibrator","Audio & haptics","Vibrator","",1.51,.09],
  ["battery","Battery & charging","Battery pouch","",1.04,.01],
  ["usb","Mainboard","USB PCB","",.83,.03],
  ["mic-bottom","Audio & haptics","Bottom microphone (illustrative)","",.78,.03],
  ["main-cam","Camera","Main camera","",.67,.02],
  ["tele","Camera","Tele camera","",.37,.01],
  ["wide","Camera","Wide camera","",.07,.02],
  ["fod","Display","Fingerprint sensor (FOD)","",.35,.22],
  ["speaker","Audio & haptics","Bottom speaker box","",-.02,-.04],
  ["prox","Mainboard","P-sensor PCB","",-.24,.03],
  ["board","Mainboard","Main PCB","",-.79,-.09],
  ["cable","Mainboard","Cable","",-1.19,-.13],
  ["stack","Mainboard","Stack PCB","",-1.48,-.18],
  ["shield-rear","Thermal","Rear shielding sheet","",-1.86,-.22],
  ["wlc","Battery & charging","WLC coil","",-2.21,-.27],
  ["top-carrier","Industrial design","Top carrier","Sabic-Dx11355RC",-2.67,-.30],
  ["bottom-carrier","Industrial design","Bottom carrier","TPI PC 616-G10/613 + SUS 304",-2.67,-.30],
  ["screws","Industrial design","Carrier screws","",-3.12,-.34],
  ["inlay-psa","Protection","Inlay PSA","",-3.57,-.39],
  ["flash","Camera","Flash PCB","",-3.94,-.40],
  ["flash-lens","Camera","Flash lens","PMMA",-4.21,-.42],
  ["deco-frame","Industrial design","Deco frame + Camera ring","Frame: TPI PC 616-G10/613 · Rings: Al6013",-4.54,-.43],
  ["inlay","Industrial design","Rear inlay","PU + GF",-5.30,-.61],
  ["deco","Industrial design","Deco metal","6061 · 0.5 mm",-5.89,-.55],
  ["cover-lens","Camera","Camera lens covers","GG3",-6.36,-.63],
].map(([id,module,name,material,station,seat])=>({id:String(id),module:String(module),name:String(name),material:String(material),station:Number(station),seat:Number(seat)}));

// Only link benchmark fields that describe this physical part. An assembly-level
// reading (e.g. phone weight) is not a measurement of each part in that assembly.
export const partMetricKeys: Record<string, string[]> = {
  display: ["cg_type", "display_inch"], vc: ["vc_area"], inlay: ["inlay_type"],
  device: ["phone_z","weight","ipxx","ipx8_height","mic"],
  deco: ["deco_ratio"], "deco-frame": ["deco_ratio"], board: ["slp"], battery: ["capacity", "capa_vol", "si_percent", "ed"],
  usb: ["charging"], "mic-top": ["mic"], "mic-bottom": ["mic"],
  wlc: ["wlc_charging"], receiver: ["top_spk"], speaker: ["bot_spk"], vibrator: ["vibrator"],
  "front-cam": ["selfie_mega", "selfie_inch"], "main-cam": ["main_mega", "main_inch"],
  wide: ["wide_mega", "wide_inch"], tele: ["tele1_mega", "tele1_inch", "tele1_zoom", "tele2_mega", "tele2_inch", "tele2_zoom"],
};

export const inspectionParts = [{id:"device",name:"Whole phone",module:"Device",material:""},...phoneParts];

// Coordinates in the reference geometry's local space, before assembly, orbit or zoom.
type Point = [number,number,number];
const locations:Record<string,Point>={
  display:[.77,.84,.04], inlay:[.32,-.55,-.02], deco:[.12,1.51,-.19], "deco-frame":[.12,1.51,-.16],
  device:[.79,.1,0], vc:[.31,.60,-.015], board:[.61,.68,0], battery:[.26,-.6,-.03],
  usb:[0,-1.57,-.058],wlc:[.15,-.3,-.02],receiver:[.14,1.53,.05],speaker:[-.43,-1.48,-.06],
  vibrator:[.60,-1.433,-.077],"mic-top":[.519,1.50,-.006],"mic-bottom":[.227,-1.46,-.006],
  "front-cam":[0,1.45,.06],"main-cam":[-.43,1.28,-.09],wide:[.05,.80,-.09],tele:[-.43,.80,-.09],
};
export const displayDiagonal: [Point,Point]=[[-.74,-1.55,.057],[.74,1.55,.057]];
export function drawingPoint(id:string,key?:string){return key==="display_inch"?displayDiagonal[1]:locations[id];}

export const readingMeaning:Record<string,string>={
  cg_type:"Front cover-glass profile, as classified in the source.",
  inlay_type:"Rear cover material or finish, as recorded.",
  deco_ratio:"Projected camera decoration area ÷ projected area of the entire phone back.",
  display_inch:"Diagonal of the display, not the width of the cover glass.",
  phone_z:"Overall phone thickness, not the mid-frame thickness.",weight:"Mass of the complete phone.",
  ipxx:"Ingress protection rating of the complete phone.",ipx8_height:"Immersion depth reported for the complete phone.",
  mic:"Total microphones in the phone, not a per-microphone reading.",
  slp:"Substrate-like PCB designation of the main board.",
  capacity:"Battery capacity.",capa_vol:"Capacity / volume as reported. The source does not specify the volume basis or unit.",
  si_percent:"Reported battery silicon percentage.",ed:"Reported battery energy density. The source does not specify a unit.",
  charging:"Wired charging power of the phone, not a rating of the USB connector alone.",
  wlc_charging:"Wireless charging power of the phone, not a rating of the coil alone.",
  top_spk:"Upper speaker specification code.",bot_spk:"Lower speaker specification code.",vibrator:"Haptic actuator specification code.",
  vc_area:"Reported vapor chamber area. The source does not specify a unit.",
};
for(const [key,name] of Object.entries({main:"Main",wide:"Wide",tele1:"First telephoto",tele2:"Second telephoto",selfie:"Front"})){
  readingMeaning[key+"_mega"]=name+" camera sensor resolution.";
  readingMeaning[key+"_inch"]=name+" camera sensor optical format, not the lens diameter.";
  if(key.startsWith("tele"))readingMeaning[key+"_zoom"]=name+" camera zoom multiplier.";
}
export function drawingValue(raw:string|undefined,unit:string){
  const value=raw?.trim();
  if(!value)return "—";
  return unit&&/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)?value+(unit==="%"||unit==="×"?"":" ")+unit:value;
}
export function decoFraction(raw:string|undefined){
  const match=/^(\d+(?:\.\d+)?|\.\d+)\s*%?$/.exec(raw?.trim()??"");
  return match&&Number(match[1])<=100?Number(match[1])/100:null;
}
