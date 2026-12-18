import { decoFraction } from "./phone-parts";

// Front/section symbols locate the reading. Only the DECO area patch is quantitative.
const sketches:Record<string,[string,number,number]>={
  display:["M8 8Q8 5 11 5H32Q35 5 35 8V57Q35 60 32 60H11Q8 60 8 57Z M10 12H33",34,12],
  inlay:["M8 8Q8 5 11 5H32Q35 5 35 8V57Q35 60 32 60H11Q8 60 8 57Z M11 9H23V22H11Z",25,40],
  device:["M8 9Q8 5 12 5H31Q35 5 35 9V56Q35 60 31 60H12Q8 60 8 56Z",32,35],
  battery:["M7 19H37V56H7Z M12 19V10H18V19 M12 28H26 M12 32H22",27,39],
  vc:["M6 12H15V7H37V39L31 45V57H6Z M9 16V53H27",23,29],
  board:["M5 17H13V10H35L39 14V39H30V46H9L5 42Z M12 21H22V32H12Z M27 18H33V25H27Z",29,36],
  usb:["M4 23H39V41H29V48H14V41H4Z M16 43H27",21,45],
  wlc:["M22 12A19 19 0 1 0 22.1 12Z M22 17A14 14 0 1 0 22.1 17Z M22 23A8 8 0 1 0 22.1 23Z",30,20],
  camera:["M5 19H34V46H5Z M34 34H40V50H36V39H34 M20 23A9 9 0 1 0 20.1 23Z",20,33],
  speaker:["M5 22H35V43H5Z M10 28H30 M10 32H30 M10 36H30",19,32],
  vibrator:["M7 22L12 18H30L36 24V42H7Z M11 39H31",21,29],
  mic:["M9 23H31V43H9Z M20 29A4 4 0 1 0 20.1 29Z",20,33],
};
export default function ReadingSketch({id,metric,raw}:{id:string;metric:string;raw?:string}){
  const ratio=metric==="deco_ratio",f=ratio?decoFraction(raw):null;
  if(ratio&&f===null)return null;
  const area=32*60*(f??0),width=Math.min(32,Math.sqrt(area)),height=width?area/width:0;
  const x=6+Math.min(2,(32-width)/2),y=3+Math.min(2,(60-height)/2);
  const type=metric==="mic"?"mic":/^(main-cam|wide|tele|front-cam)$/.test(id)?"camera":id==="receiver"?"speaker":id;
  const [path,ax,ay]=metric==="phone_z"?["M18 7Q21 4 24 7V56Q21 59 18 56Z M14 32H28",24,32]:
    metric==="display_inch"?[sketches.display[0]+" M10 57L33 8",33,8]:
    sketches[type]??["",20,30];
  const px=ratio?x+width/2:ax,py=ratio?y+height/2:ay;
  return <svg className="se-projection" viewBox="0 0 62 66" aria-hidden="true">
    {ratio?<><rect x="6" y="3" width="32" height="60" fill="#eff3f8" stroke="#8fa1b4"/>
      <rect data-area-share={f} x={x} y={y} width={width} height={height} fill="#507ba9"/></>:
      <path d={path} fill="none" stroke="#60758b" strokeWidth="1.25" strokeLinejoin="round"/>}
    {(!ratio||f!==0)&&<><path d={`M${px} ${py} L46 32 H61`} fill="none" stroke="#507ba9"/>
      <circle cx={px} cy={py} r="1.6" fill="#375b81"/></>}
  </svg>;
}
