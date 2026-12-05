// Shared by the editable timeline, read-only tracker, summaries and server gates.
export const MATERIAL_ITEMS = [
 ['solar_panel','Solar Panel'],['inverter','Inverter'],['battery','Battery'],['purlin','Purlin'],
 ['rafter','Rafter'],['nut_bolt','Nut and Bolt'],['base_plate','Base Plate'],['anchor_fastener','Anchor Fastener'],
 ['lightning_arrester','LA (Lightning Arrester)'],['earthing','Earthing'],['ac_wire','AC Wire'],['dc_wire','DC Wire'],
 ['acdb','ACDB'],['dcdb','DCDB'],['cable_tie','Cable Tie'],['pipe','Pipe'],
].map(([id,label])=>({id,label}));
export const isOffGrid = data => data?.system === 'Off-grid';
export const offGridTrackingStep = id => ['registration','net_metering','dcr_registration','subsidy_request','subsidy_disbursal'].includes(id);
export const offGridPhase = name => ['Net Metering','Meter & grid connection','DCR Registration','DCR','Testing & commissioning'].includes(name);
export const applicablePhases = data => (data.phases||[]).filter(phase=>phase.name!=='Quality inspection'&&!(isOffGrid(data)&&offGridPhase(phase.name)));
export const materialSelectionCount = data => MATERIAL_ITEMS.filter(item=>data?.items?.[item.id]===true).length;
