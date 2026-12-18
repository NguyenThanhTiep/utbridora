// Real Cloud transport test with synthetic browser media. No two-human acceptance.
// Explicit --run-cloud-media required. No API key/JWT/provider error text output.
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('../../web-demo/node_modules/@playwright/test');
const args = process.argv.slice(2);
const arg = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const config = arg('--config', path.resolve(__dirname, '../../../../../.local-data/workspace-upgrade-20261204/livekit.env.private'));
const report = arg('--report', path.resolve(__dirname, '../../../../../outputs/workspace-upgrade-20261204/LIVEKIT_CLOUD_MEDIA_SMOKE.json'));

(async () => {
  if (!args.includes('--run-cloud-media')) { console.log('NOOP: --run-cloud-media required.'); return; }
  const { loadConfig } = await import('./lib.mjs');
  const { result } = await loadConfig(config);
  if (!result.ready) { console.log(JSON.stringify({ status: result.code, providerCalled: false })); process.exitCode = 2; return; }
  const child = spawn(process.execPath, ['check.mjs','--serve','--config',config], { cwd: __dirname, stdio: ['ignore','pipe','pipe'], windowsHide: true });
  let log = '', browser, host, csrf, stage = 'START_LOCAL_SERVER', failure = false;
  const observations = { syntheticMedia: true, providerConnected: false, twoBrowserEndpointsConnected: false, remoteVideoRendered: false,
    remoteAudioSubscribed: false, providerSawTwoParticipants: false, attendeeDisconnectedAfterRemoval: false,
    oldAttendeeTokenRejected: false, cleanupConfirmed: false, realTwoHumanCallVerified: false, applicationIntegrationVerified: false };
  child.stdout.on('data', x => { log += x.toString(); });
  async function post(route) {
    const r = await fetch('http://127.0.0.1:8788' + route, { method: 'POST', headers: { Origin: 'http://127.0.0.1:8788', 'Content-Type': 'application/json', 'X-Probe-CSRF': csrf }, body: '{}' });
    if (!r.ok) throw Error('SAFE_LOCAL_OPERATION_FAILED'); return r.json();
  }
  try {
    for (let i=0;i<50&&!log.includes('Local diagnostic:');i++) await new Promise(r=>setTimeout(r,100));
    if (!log.includes('Local diagnostic:')) throw Error('SAFE_START_FAILED');
    browser = await chromium.launch({ channel: 'msedge', headless: true,
      args: ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'] });
    const pages = [];
    let attendeeToken, attendeeUrl;
    for (const role of ['HOST','ATTENDEE']) {
      stage = 'CONNECT_' + role;
      const context = await browser.newContext({ permissions: ['camera','microphone'] });
      const page = await context.newPage();page.setDefaultTimeout(25_000);pages.push(page);
      await page.goto('http://127.0.0.1:8788/');
      if (role==='HOST') { host=page;csrf=await page.locator('meta[name="probe-csrf"]').getAttribute('content'); }
      await page.selectOption('#role',role);
      const reply = page.waitForResponse(r=>r.url()==='http://127.0.0.1:8788/join');
      await page.click('#join');const response=await reply;
      if(response.status()!==200)throw Error('SAFE_JOIN_FAILED');
      if(role==='ATTENDEE'){const credential=await response.json();attendeeToken=credential.token;attendeeUrl=credential.url;}
      await page.locator('#camera:not([disabled])').waitFor();
      await page.click('#camera');await page.click('#microphone');
      await page.waitForFunction(()=>room.localParticipant.isCameraEnabled&&room.localParticipant.isMicrophoneEnabled);
    }
    observations.providerConnected=true;stage='WAIT_REMOTE_TRACKS';
    for(const page of pages){
      await page.waitForFunction(()=>room.remoteParticipants.size===1&&[...room.remoteParticipants.values()].every(p=>[...p.videoTrackPublications.values()].some(t=>t.isSubscribed)&&[...p.audioTrackPublications.values()].some(t=>t.isSubscribed)));
      await page.waitForFunction(()=>document.querySelectorAll('video').length>=2&&[...document.querySelectorAll('video')].every(v=>v.readyState>=2));
    }
    observations.twoBrowserEndpointsConnected=true;observations.remoteVideoRendered=true;observations.remoteAudioSubscribed=true;
    const status=await post('/status');observations.providerSawTwoParticipants=status.observations.twoParticipantsObserved;
    if(!observations.providerSawTwoParticipants)throw Error('SAFE_PROVIDER_COUNT_FAILED');
    stage='REMOVE_ATTENDEE';await post('/remove-attendee');
    await pages[1].waitForFunction(()=>room.state==='disconnected');observations.attendeeDisconnectedAfterRemoval=true;
    stage='RETRY_REVOKED_TOKEN';
    const result=await pages[1].evaluate(async ({url,token})=>{
      const peer=new LivekitClient.Room();let timer;
      try{return await Promise.race([peer.connect(url,token).then(()=> 'connected',()=> 'rejected'),new Promise(resolve=>{timer=setTimeout(()=>resolve('timeout'),12_000);})]);}
      finally{clearTimeout(timer);await peer.disconnect();}
    },{url:attendeeUrl,token:attendeeToken});
    attendeeToken='';attendeeUrl='';observations.oldAttendeeTokenRejected=result==='rejected';
    if(!observations.oldAttendeeTokenRejected)throw Error('SAFE_REVOKED_TOKEN_NOT_REJECTED');
    stage='END_AND_CLEANUP';const end=await post('/end');observations.cleanupConfirmed=end.observations.cleanupConfirmed;
    if(!observations.cleanupConfirmed)throw Error('SAFE_CLEANUP_PENDING');
    stage='COMPLETE';
  }catch{failure=true;process.exitCode=1;}
  finally{
    if(csrf&&!observations.cleanupConfirmed){try{observations.cleanupConfirmed=(await post('/end')).observations.cleanupConfirmed;}catch{/* Keep false; no provider error text. */}}
    if(browser)await browser.close();child.kill();
    await fs.mkdir(path.dirname(report),{recursive:true});
    const data={status:failure?'CLOUD_SYNTHETIC_MEDIA_SMOKE_FAILED':'CLOUD_SYNTHETIC_MEDIA_SMOKE_PASS_NOT_HUMAN_OR_APP_ACCEPTANCE',stage,observedAt:new Date().toISOString(),observations};
    await fs.writeFile(report,JSON.stringify(data,null,2)+'\n');console.log(JSON.stringify(data));
  }
})().catch(()=>{console.log('SAFE_CLOUD_SMOKE_SETUP_FAILED');process.exitCode=1;});
