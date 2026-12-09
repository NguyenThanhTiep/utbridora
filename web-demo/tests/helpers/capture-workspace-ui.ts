import {expect,type Page} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
/** Component visual evidence uses synthetic API fixtures; it is not production acceptance. */
export async function captureWorkspaceUi(page:Page,name:string){
 const directory=resolve(process.env.WORKSPACE_SCREENSHOT_ROOT||resolve(process.cwd(),'../../../../outputs/workspace-uiux-20261206/HINH_ANH'));await mkdir(directory,{recursive:true});const checks=[];
 for(const [size,width,height] of [['desktop',1440,1000]] as const){await page.setViewportSize({width,height});await page.evaluate(()=>document.fonts.ready);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);const session=await page.context().newCDPSession(page);const tree=await session.send('Accessibility.getFullAXTree');await session.detach();const unnamed=tree.nodes.filter(n=>!n.ignored&&['button','textbox','combobox','checkbox','searchbox'].includes(String(n.role?.value))&&!String(n.name?.value||'').trim()).map(n=>({role:n.role?.value}));expect(unnamed).toEqual([]);await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:resolve(directory,name+'_'+size+'.png'),fullPage:true});checks.push({size,width,height,noPageHorizontalOverflow:true,visibleControlsHaveAccessibleNames:true});}
 await writeFile(resolve(directory,name+'.json'),JSON.stringify({recordedAt:new Date().toISOString(),name,syntheticApiFixtures:true,checks},null,2)+'\n');
}
