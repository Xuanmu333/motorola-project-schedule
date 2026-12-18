import { bannerArt } from "@/lib/weekly-banner";

export default function WeeklyReportBanner({program}:{program:string}) {
  return <table data-weekly-banner="" role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{width:"100%",borderCollapse:"collapse"}}>
    <tbody><tr><td data-weekly-art="banner" style={{padding:0,backgroundColor:"#061626",backgroundImage:`url("${bannerArt}")`,backgroundSize:"100% 100%",backgroundRepeat:"no-repeat"}}>
      <table width="100%" role="presentation" cellPadding={0} cellSpacing={0} style={{tableLayout:"fixed",height:108}}><tbody><tr>
        <td width="30%" aria-hidden="true"></td>
        <td style={{padding:"8px 80px 8px 0",verticalAlign:"middle",textAlign:"right"}}>
          <div data-weekly-title="" style={{display:"inline-block",maxWidth:"100%",textAlign:"left",color:"#fff",fontFamily:"Montserrat, Arial, sans-serif",fontWeight:700,fontSize:"21pt",letterSpacing:"-0.28px",lineHeight:1.16,overflowWrap:"anywhere"}}>
          <div>MBG Product Development Center, PDIII</div>
          <div>Weekly {program} Program Progress Letter</div>
          </div>
        </td>
        <td width="2.8125%" aria-hidden="true"></td>
      </tr></tbody></table>
    </td></tr></tbody>
  </table>;
}
