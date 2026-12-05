import test from 'node:test';
import assert from 'node:assert/strict';
import {customerNotification,notificationDetails} from '../lib/notification-context.mjs';
import {translateCrm} from '../lib/crm-language.mjs';

test('customer context preserves names and translates only the event, including legacy messages',()=>{
 const name='Completed · मंजू देवी';
 const message=customerNotification(name,'Bank approval: Approved');
 const saved=notificationDetails({message,entity_id:'p'});
 assert.equal(saved.customerName,name);assert.equal(translateCrm(saved.message,'hi'),'बैंक अनुमोदन: मंज़ूर');
 assert.equal(customerNotification('A\nB','Task assigned: Call'),'Customer: A B\nTask assigned: Call');
 const project={id:'p',lead_id:'l',data:{name:'Old customer'},status:'Completed'},lead={id:'l',name:'Current customer'};
 const legacy=notificationDetails({message:'Project updated: Completed',entity_id:'p'},{projects:[project],leads:[lead]});
 assert.equal(legacy.customerName,'Current customer');assert.equal(legacy.project,project);
 assert.equal(notificationDetails({message,entity_id:'p'},{projects:[project],leads:[lead]}).customerName,name,'historical names remain intact');
 assert.equal(notificationDetails({message,entity_id:'p'}).project,undefined,'a notification does not grant access to the project');
});
