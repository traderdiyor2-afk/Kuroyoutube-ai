import { createServer, type IncomingMessage } from "node:http";
import { createReadStream } from "node:fs";
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { getVideoMetadata } from "@remotion/renderer";
import { FPS, totalFrames } from "../remotion/timeline";
import type { RenderEvent, RenderJob, RenderJobScene } from "../src/services/renderContract";
import { readWorkerConfig, runRender } from "../src/worker/runRender";

const SECRET="kuro-anime-preview-secret-at-least-32-characters";
const PROJECT_ID="kuroanime20s00000000000000001";
const BRAND={name:"KURO",color:"#155EEF",avatarUrl:null,cta:"The next story begins now."};
const work=await mkdtemp(path.join(os.tmpdir(),"kuro-anime-"));
const assets=path.join(work,"assets"); await mkdir(assets,{recursive:true});
const run=(cmd:string,args:string[])=>execFileSync(cmd,args,{stdio:"inherit"});
const narrations=[
  "When the last light disappears, one shadow still stands.",
  "A portal tears open. Something ancient has crossed over.",
  "Kuro awakens the power hidden inside his heart.",
  "One strike. One promise. The darkness falls."
];
for(let i=0;i<4;i++){
 const wav=path.join(assets,`voice-${i}.wav`), mp3=path.join(assets,`voice-${i}.mp3`);
 run("espeak-ng",["-v","en-us+m3","-s","158","-p","35","-a","175","-w",wav,narrations[i]]);
 run("ffmpeg",["-y","-loglevel","error","-i",wav,"-af","apad=pad_dur=5,atrim=0:5","-ar","44100","-ac","2",mp3]);
}
const events:RenderEvent[]=[]; let base="";
const upload=path.join(work,"kuro-anime-20s.mp4");
const readBody=(req:IncomingMessage)=>new Promise<Buffer>((resolve,reject)=>{const c:Buffer[]=[];req.on("data",(x:Buffer)=>c.push(x));req.on("end",()=>resolve(Buffer.concat(c)));req.on("error",reject);});
const server=createServer(async(req,res)=>{
 const url=new URL(req.url??"/","http://localhost");
 if(req.method==="GET"&&url.pathname.startsWith("/assets/")){
  const file=path.join(assets,path.basename(url.pathname));
  res.writeHead(200,{"content-type":file.endsWith(".mp3")?"audio/mpeg":"video/mp4"}); createReadStream(file).pipe(res); return;
 }
 if(req.method==="PUT"&&url.pathname==="/upload/video.mp4"){await writeFile(upload,await readBody(req));res.writeHead(200).end("{}");return;}
 if(req.method==="POST"&&url.pathname==="/api/render/webhook"){
  if(req.headers.authorization!==`Bearer ${SECRET}`){res.writeHead(401).end();return;}
  const event=JSON.parse((await readBody(req)).toString()) as RenderEvent;events.push(event);
  const json=(x:unknown)=>res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify(x));
  if(event.event==="started"){
   const scenes:RenderJobScene[]=[
    {sceneIndex:0,audioUrl:`${base}/assets/voice-0.mp3`,imageUrl:null,videoClipUrl:`${base}/assets/kuro-blender.mp4`,durationSeconds:5,words:[],narrationText:narrations[0],visualPrompt:"Original anime hero in a neon city",visualPlan:{engine:"blender",intent:"3d-character-animation",reason:"Rendered character animation from Blender",fallbackOrder:["blender"],requiresTopicMatch:true}},
    {sceneIndex:1,audioUrl:`${base}/assets/voice-1.mp3`,imageUrl:null,videoClipUrl:null,durationSeconds:5,words:[],narrationText:narrations[1],visualPrompt:"A glowing dimensional portal with rotating energy rings and a mechanical beast emerging",visualEngine:"threejs",requireWebGL:true,visualPlan:{engine:"threejs",intent:"spatial-3d",reason:"Live animated Three.js portal scene",fallbackOrder:["threejs"],requiresTopicMatch:true}},
    {sceneIndex:2,audioUrl:`${base}/assets/voice-2.mp3`,imageUrl:null,videoClipUrl:`${base}/assets/kuro-manim.mp4`,durationSeconds:5,words:[],narrationText:narrations[2],visualPrompt:"Manim kinetic typography and energy awakening animation",visualPlan:{engine:"manim",intent:"motion-graphics",reason:"Rendered kinetic typography from Manim",fallbackOrder:["manim"],requiresTopicMatch:true}},
    {sceneIndex:3,audioUrl:`${base}/assets/voice-3.mp3`,imageUrl:null,videoClipUrl:`${base}/assets/kuro-blender.mp4`,durationSeconds:5,words:[],narrationText:narrations[3],visualPrompt:"Kuro faces the portal beast in a cinematic anime showdown",visualPlan:{engine:"blender",intent:"3d-character-animation",reason:"Blender character scene reused for finale",fallbackOrder:["blender"],requiresTopicMatch:true}}
   ];
   const job:RenderJob={projectId:PROJECT_ID,format:"SHORT",captions:false,brand:BRAND,maxBytes:100*1024*1024,upload:{url:`${base}/upload/video.mp4`,method:"PUT",headers:{"Content-Type":"video/mp4"}},scenes};
   return json({job});
  }
  if(event.event==="rendered")return json({videoUrl:`${base}/upload/video.mp4`,publish:null});
  return json({ok:true});
 }
 res.writeHead(404).end();
});
await new Promise<void>(r=>server.listen(0,"127.0.0.1",r));base=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
try{
 const blender=process.env.KURO_BLENDER_MP4!,manim=process.env.KURO_MANIM_MP4!;
 await writeFile(path.join(assets,"kuro-blender.mp4"),await readFile(blender));
 await writeFile(path.join(assets,"kuro-manim.mp4"),await readFile(manim));
 const result=await runRender(readWorkerConfig({...process.env,APP_URL:base,RENDER_WEBHOOK_SECRET:SECRET,PROJECT_ID,GITHUB_RUN_ID:"kuro-anime-20s",RENDER_OUT_DIR:path.join(work,"out")}));
 if(result.outcome==="ignored")throw new Error(`Render skipped: ${result.reason}`);
 const meta=await getVideoMetadata(upload);
 const expected=totalFrames([{durationSeconds:5},{durationSeconds:5},{durationSeconds:5},{durationSeconds:5}],{...BRAND,avatarSrc:null})/FPS;
 const checks=[["20-second portrait video",Math.abs((meta.durationInSeconds??0)-expected)<.2],["1080x1920 output",meta.width===1080&&meta.height===1920],["H.264 with audio",meta.codec==="h264"&&meta.audioCodec!==null],["rendered webhook completed",events.some(e=>e.event==="rendered")],["output exists",(await stat(upload)).size===result.sizeBytes]];
 checks.forEach(([label,ok])=>console.log(`${ok?"PASS":"FAIL"} ${label}`));
 if(checks.some(x=>!x[1]))throw new Error("Acceptance checks failed");
 if(process.env.SMOKE_KEEP_OUTPUT)await writeFile(process.env.SMOKE_KEEP_OUTPUT,await readFile(upload));
 console.log(`KURO ANIME READY ${meta.durationInSeconds}s ${(result.sizeBytes/1e6).toFixed(1)}MB`);
}finally{server.close();await rm(work,{recursive:true,force:true});}
