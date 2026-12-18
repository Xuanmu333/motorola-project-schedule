import {redirect} from "next/navigation";
import {requireViewer} from "@/lib/auth-guard";
import ReviewWorkspace from "./ReviewWorkspace";
export const metadata={title:"Review Assistant · TPM"};
export const dynamic="force-dynamic";
export default async function ReviewAssistantPage(){
  const access=await requireViewer("function-tpm");
  if(!access.ok){if(access.response.status===503)throw Error("Cannot verify TPM access.");redirect("/pdc-landing.html?requestPage=function-tpm");}
  const login=access.session.email.split("@")[0];
  return <ReviewWorkspace key={access.session.email} login={login.charAt(0).toUpperCase()+login.slice(1)}/>;
}
