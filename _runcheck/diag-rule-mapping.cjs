const path=require('path');
const SRC='F:/222222/教师喊话系统/教师喊话系统-读书声集成版/教师喊话系统-局域网版/客户端源码/src';
const {createReadingEngine}=require(path.join(SRC,'reading.js'));
function pad(n){return String(n).padStart(2,'0')}
function hhmm(d){return pad(d.getHours())+':'+pad(d.getMinutes())}
function MockBW(o){this.o=o||{};this.webContents={on:()=>{},send:()=>{}};this.isDestroyed=()=>false;this.isMinimized=()=>false;this.loadFile=()=>{};this.on=()=>{};this.close=()=>{};this.show=()=>{};this.focus=()=>{};this.setAlwaysOnTop=()=>{};this.setFullScreen=()=>{};this.isFullScreen=()=>false;this.isMaximized=()=>false;this.restore=()=>{}}
(async()=>{
  const now=new Date();
  const w={id:'tw_diag',days:[1,2,3,4,5,6,7],start:hhmm(new Date(now.getTime()-2*60000)),end:hhmm(new Date(now.getTime()+20*60000)),autoStage:true,enabled:true};
  // 完全照搬服务端 /api/reading/effective 的真实 camelCase 结构
  const effective={grade:'高一A级',inWindow:true,currentWindow:w,nextWindow:null,minutesLeft:20,
    rule:{id:'rr',scope:'grade',grade:'高一A级',schoolId:'s1',thresholdDb:30,holdSeconds:1,windowSeconds:30,frameRatio:0.6,cooldownSeconds:1,maxRewardsPerSession:10,activeWindows:'',timeWindows:[w],enabled:true}};
  const posts=[];
  const api=async(b,p,o)=>{if(String(p).startsWith('/api/reading/effective'))return effective;if(String(p).startsWith('/rest/v1/reading_events')){if(o&&o.method==='POST')posts.push(o.body);return[{}]}return[]};
  const e=createReadingEngine({BrowserWindow:MockBW,ipcMain:{on:()=>{},removeListener:()=>{}},RENDERER:'',
    getConfig:()=>({serverUrl:'http://x',readingGrade:'高一A级',classroomId:'c1',readingCal:90}),api,log:()=>{},onStateChange:()=>{}});
  await e.loadRules();
  e.start();
  for(let i=0;i<30;i++){e.onFrame({dbfs:-40,frameMs:100});await new Promise(r=>setTimeout(r,55));}
  const t=e.getTelemetry();
  console.log('threshold=',t.threshold,'holdSeconds=',t.holdSeconds,'maxRewards=',t.maxRewards,'state=',t.state,'events=',posts.length);
  console.log(posts.length?'RESULT: 达标可触发':'RESULT: 达标完全不触发（字段映射/时段判定失效）');
  e.dispose();
})();
