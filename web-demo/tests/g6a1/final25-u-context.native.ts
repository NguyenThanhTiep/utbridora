
import {test, expect} from '@playwright/test';
import {actor, receipt, screenshot} from './final25-native-support';

test('U drops conversation history when the Mentor changes authorized assignment', async ({browser})=>{
    const {page, context} = await actor(browser,'mentor@example.test',false,{now:'2027-01-18T03:01:00Z'});
    const first='73456e4b-d343-41dd-a122-6ea95bde0eaa';
    const second='4ed71251-4786-4bad-b18b-2cf92d5bfc14';
    const u=page.getByRole('complementary',{name:'Trợ lý UTBridora',exact:true});
    const launch=u.getByRole('button',{name:'Mở trợ lý UTBridora',exact:true});
    const input=u.getByRole('textbox',{name:'Câu hỏi cho trợ lý',exact:true});
    const choices=page.getByLabel('Phân công đang làm việc',{exact:true});
    const line1='Tôi có thể làm gì với báo cáo tuần?';
    const line2='Tôi có thể mở nhiệm vụ ở đâu?';
    const unsent='Nội dung đang nhập khi đổi phân công';
    try {
        await page.goto('/workspace/internship/groups');
        await choices.selectOption(first);
        await expect(choices).toHaveValue(first);
        await launch.click();
        const ask=async (message:string, expectedScope:string)=>{
            await input.fill(message);
            const response=page.waitForResponse(x=>x.url().endsWith('/assistant/chat')&&x.request().method()==='POST');
            await u.getByRole('button',{name:'Gửi câu hỏi',exact:true}).click();
            const got=await response;
            expect(got.status()).toBe(200);
            const call=got.request().postDataJSON();
            expect(call.scope.contextId).toBe(expectedScope);
            expect(call.history).toEqual([]);
            await expect(u.getByRole('log',{name:'Cuộc trò chuyện',exact:true})).toContainText(message);
            return {context:call.scope.contextId,status:got.status(),history:call.history.length};
        };
        const a=await ask(line1,first);
        await input.fill(unsent);
        await input.press('Escape');
        await expect(launch).toBeFocused();
        await choices.selectOption(second);
        await expect(choices).toHaveValue(second);
        await launch.click();
        await expect(input).toHaveValue(unsent);
        await expect(u).not.toContainText(line1);
        const b=await ask(line2,second);
        await screenshot(page,'U-scope-after');
        receipt('U-scope-proof',{status:'PASS',before:a,after:b,staleHistoryAbsent:true,inputRetained:true});
    } finally {await context.close();}
});
