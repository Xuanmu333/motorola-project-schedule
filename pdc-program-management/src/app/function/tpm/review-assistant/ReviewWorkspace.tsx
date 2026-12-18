"use client";
import {useEffect,useRef,useState} from "react";
import {PaperPlaneRight, Sparkle, Crosshair, CircleNotch, NotePencil, TextAlignLeft, CopySimple} from "@phosphor-icons/react";
import AppleSelect from "@/components/AppleSelect";
import {Modal} from "@/components/automation/ui";
import {QUESTION_CATEGORIES as bank} from "@/lib/review-bank";
import {personalProviders,requestTpmReviewAnswer,requestPersonalReviewAnswer,type Review,type ReviewMode,type PersonalReviewApi} from "@/lib/review-assistant";
import ReviewApiPicker,{account} from "./ReviewApiPicker";
import "./review.css";
export default function ReviewWorkspace({login}:{login:string}){
  const [visit,setVisit]=useState(0);
  useEffect(()=>{
    const restored=(event:PageTransitionEvent)=>{if(event.persisted)setVisit(v=>v+1);};
    window.addEventListener("pageshow",restored);
    return ()=>window.removeEventListener("pageshow",restored);
  },[]);
  return <MeetingWorkspace key={visit} login={login}/>;
}
type Turn={kind:"note";text:string}|{kind:ReviewMode;scope:string;topic?:string;status:"pending"|"done"|"error";text:string};
const actionLabel={general:"General deep dive",topic:"Topic deep dive",summary:"Generate summary"};
function MeetingWorkspace({login}:{login:string}){
  const [turns,setTurns]=useState<Turn[]>([]),[draft,setDraft]=useState(""),[scope,setScope]=useState("");
  const [topicOpen,setTopicOpen]=useState(false),[confirmClear,setConfirmClear]=useState(false);
  const [query,setQuery]=useState(""),[category,setCategory]=useState(""),[bankOpen,setBankOpen]=useState(false);
  const [notice,setNotice]=useState("");
  const [api,setApi]=useState<PersonalReviewApi|null>(null);
  const [connection,setConnection]=useState<"loading"|"ready"|"error">("loading");
  const [externalApproved,setExternalApproved]=useState(false),[confirmMode,setConfirmMode]=useState<ReviewMode|null>(null);
  useEffect(()=>{
    const c=new AbortController();
    account({action:"restore"},c.signal).then(r=>{if(!c.signal.aborted){setApi(r.api);setConnection("ready");}})
      .catch(()=>{if(!c.signal.aborted){setConnection("error");setNotice("Could not restore your API connection. Choose a connection before using AI.");}});
    return ()=>c.abort();
  },[]);
  const request=useRef<AbortController|null>(null),notesRef=useRef<HTMLTextAreaElement>(null),log=useRef<HTMLDivElement>(null);
  const noteCount=turns.filter(m=>m.kind==="note").length;
  const busy=turns.some(m=>m.kind!=="note"&&m.status==="pending");
  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[turns]);
  function editTopic(value?:string){
    if(value!==undefined)setScope(value);
    setTopicOpen(true);setBankOpen(false);notesRef.current?.focus();
  }
  function send(){
    if(topicOpen){void ask("topic");return;}
    const text=draft.trim();if(!text||request.current)return;
    setTurns(prev=>[...prev,{kind:"note",text}]);setDraft("");setNotice("");notesRef.current?.focus();
  }
  function clearDiscussion(){
    request.current?.abort();request.current=null;
    setExternalApproved(false);setConfirmMode(null);
    setTurns([]);setDraft("");setScope("");setTopicOpen(false);setConfirmClear(false);setNotice("Ready for the next discussion.");
    requestAnimationFrame(()=>notesRef.current?.focus());
  }
  async function copySummary(summary:string,content:Element|null){
    try{await navigator.clipboard.writeText(summary);setNotice("Conclusion copied.");}
    catch{const selection=window.getSelection();if(selection&&content){const range=document.createRange();range.selectNodeContents(content);selection.removeAllRanges();selection.addRange(range);}
      setNotice("Clipboard unavailable. Use your device’s Copy command on the selected conclusion.");}
  }
  async function ask(mode:ReviewMode,confirmed=false){
    if(connection!=="ready"||request.current||!noteCount||(mode==="topic"&&!scope.trim()))return;
    if(api&&api.provider!=="lenovo"&&!externalApproved&&!confirmed){setConfirmMode(mode);return;}
    const history:Review=turns.flatMap<Review[number]>(m=>m.kind==="note"?[m]:
      m.kind!=="summary"&&m.status==="done"?[{kind:m.kind,text:m.text,scope:m.scope}]:[]);
    const sentScope=mode==="topic"?scope.trim():"",index=turns.length;
    const controller=new AbortController();request.current=controller;setNotice("");
    setTurns(prev=>[...prev,{kind:mode,status:"pending",scope:sentScope,text:""}]);
    if(mode==="topic"){setScope("");setTopicOpen(false);}
    function finish(status:"done"|"error",text:string,topic?:string){
      if(!controller.signal.aborted)setTurns(prev=>prev.map((m,i)=>i===index?{kind:mode,scope:sentScope,status,text,topic}:m));
    }
    try{const answer=api?await requestPersonalReviewAnswer(api,mode,history,sentScope,controller.signal):await requestTpmReviewAnswer(mode,history,sentScope,controller.signal);finish("done",answer.text,answer.topic);}
    catch(e){finish("error",(e as Error).message);}
    finally{if(request.current===controller)request.current=null;}
  }
  const matches=bank.filter(c=>!category||c.code===category).map(c=>({...c,questions:c.questions.filter(q=>(q+c.name).toLowerCase().includes(query.trim().toLowerCase()))})).filter(c=>c.questions.length);
  const count=matches.reduce((n,c)=>n+c.questions.length,0);
  return <main aria-label="Review Assistant" className="workspace-page-frame review-page"><div className="workspace-content-surface overflow-hidden"><div className="review-columns">
    <section className="review-bank" aria-label="Question bank"><button className="review-bank-toggle review-button" aria-expanded={bankOpen} onClick={()=>setBankOpen(!bankOpen)}>Question bank</button>
    <div className="review-bank-content" data-open={bankOpen}><div className="review-sticky"><small>Reference library</small><h2>Question bank</h2>
    <p>Browse prompts during the meeting. Select one to use as the scope of a topic deep dive.</p>
    <input aria-label="Search questions" placeholder="Search questions or categories" value={query} onChange={e=>setQuery(e.target.value)}/>
    <AppleSelect ariaLabel="Question category" value={category} options={[{value:"",label:"All categories"},...bank.map(c=>({value:c.code,label:c.code+" · "+c.name}))]} onChange={setCategory}/>
    <small>{count} questions</small></div>
    {matches.map(c=><div className="review-group" key={c.code}><h3>{c.code} · {c.name}</h3>{c.questions.map(q=><button disabled={busy} className="review-question" key={q} onClick={()=>editTopic(q)}>{q}</button>)}</div>)}{!count&&<p>No matching questions.</p>}</div></section>
    <section className="review-chat" aria-label="Meeting conversation"><header><span className="review-avatar"><Sparkle size={27} weight="fill"/></span><div className="review-identity"><h2>Hi {login}, what are we reviewing today?</h2></div><ReviewApiPicker active={api} state={connection} disabled={busy} onApply={v=>{setApi(v);setConnection("ready");setExternalApproved(!!v&&v.provider!=="lenovo");setNotice("");}}/></header>
    <div className="review-transcript" ref={log} role="log" aria-label="Review conversation">
    {turns.map((m,i)=>m.kind==="note"?<article className="review-bubble note" key={i}><strong>You · Meeting notes</strong>{m.text}</article>:
      <article className="review-bubble ai" key={i}><span className="review-avatar"><Sparkle size={16} weight="fill"/></span><strong>{m.kind==="summary"?"Meeting conclusions":actionLabel[m.kind]}{m.kind==="topic"&&m.topic&&` – ${m.topic}`}</strong>
      {m.status==="pending"?<span className="review-pending" role="status"><CircleNotch aria-hidden="true" size={18}/>{m.kind==="summary"?"Summarizing notes…":"Preparing questions…"}</span>:
        m.status==="done"&&m.kind!=="summary"?<ol className="review-questions">{m.text.split(/\n(?=\d+\. )/).map((q,j)=><li key={j}>{q.replace(/^\d+\. /,"")}</li>)}</ol>:<div>{m.text}</div>}
      {m.kind==="summary"&&m.status==="done"&&<button className="review-button" onClick={e=>copySummary(m.text,e.currentTarget.previousElementSibling)}><CopySimple size={14}/>Copy</button>}</article>)}</div>
    <div className="review-intro"><div className="review-actions">
    <button disabled={!noteCount||busy||connection!=="ready"} onClick={()=>ask("general")}><Sparkle size={16}/>General</button>
    <button disabled={!noteCount||busy} aria-pressed={topicOpen} onClick={()=>editTopic()}><Crosshair size={16}/>Topic</button>
    <button disabled={!noteCount||busy||connection!=="ready"} onClick={()=>ask("summary")}><TextAlignLeft size={16}/>Generate summary</button>
    <button disabled={!turns.length&&!draft&&!scope} onClick={()=>setConfirmClear(true)}>Clear</button></div></div>
    <div className="review-composer"><div className="review-mode"><label className="sr-only" htmlFor="review-note">{topicOpen?"Topic scope":"Meeting notes"}</label>
    {topicOpen&&<button className="review-topic-tag" aria-label="Return to meeting notes" onClick={()=>{setTopicOpen(false);notesRef.current?.focus();}}>Topic ×</button>}</div>
    <div className="review-entry"><NotePencil aria-hidden="true" size={21}/><textarea id="review-note" ref={notesRef} rows={2} value={topicOpen?scope:draft} maxLength={topicOpen?4000:undefined} placeholder={topicOpen?"What should the questions focus on?":"Add a meeting note…"} onChange={e=>(topicOpen?setScope:setDraft)(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault();send();}}}/>
    <button aria-label={topicOpen?"Send topic":"Send meeting note"} className="review-button primary apple-tooltip-trigger" data-tooltip={topicOpen?"Send topic":"Send meeting note"} disabled={busy||(topicOpen?!scope.trim()||!noteCount||connection!=="ready":!draft.trim())} onClick={send}><PaperPlaneRight size={18} weight="fill"/></button></div>
    {notice&&<div role="status">{notice}</div>}</div></section></div></div>
    {confirmMode&&api&&<Modal title="Confirm external connection" className="review-dialog" onClose={()=>setConfirmMode(null)}><h2>Use {personalProviders[api.provider].name} for this meeting?</h2><p>Confirm you are authorized to send this meeting’s notes and review history to this provider.</p><div className="review-actions"><button onClick={()=>setConfirmMode(null)}>Cancel</button><button className="primary" onClick={()=>{setExternalApproved(true);setConfirmMode(null);void ask(confirmMode,true);}}>Confirm and send</button></div></Modal>}
    {confirmClear&&<Modal title="Clear this discussion?" className="review-dialog" onClose={()=>setConfirmClear(false)}><h2>Clear this discussion?</h2><p>Notes, deep dives and conclusions cannot be recovered. Copy anything you need before starting the next topic.</p><div className="review-actions"><button onClick={()=>setConfirmClear(false)}>Cancel</button><button className="primary" onClick={clearDiscussion}>Clear discussion</button></div></Modal>}</main>;
}
