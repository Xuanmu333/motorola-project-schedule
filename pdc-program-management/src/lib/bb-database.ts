// Physical keys are independent of the labels used by BB charts and editors.
export const BB_BOOK = "1T809JSILrf-b4KtXMcUSea3blYg8jEC8p4w-LVznYpc";
export const BB_FIELDS = "bb_fields";
export const BB_TABLES: Record<string,string> = {
  "thermal-mdu30":"bb_thermal_mdu30", "thermal-capacity":"bb_thermal_dissipation",
  "phone-charging":"bb_phone_charging", "watch-charging":"bb_watch_charging", "earbuds-charging":"bb_earbuds_charging",
};
export const bbDatabaseEnabled = () => process.env.BB_STORAGE_MODE === "normalized-v1";
const keys: Record<string,string> = {
  "Project":"project_name","Scenarios":"version_code","Category":"category","Test scenarios":"scenario_name",
  "Front":"front_c","Backlight":"backlight_c","Back Glass":"back_glass_c","Back Plastic/PU":"back_plastic_pu_c","Back Metal":"back_metal_c","Metal Frame":"metal_frame_c",
  "Form factor":"form_factor","Posture":"posture","Scenario ID":"scenario_id","Slot":"slot","Unit No":"unit_no","Infrared cam No":"infrared_cam_no","Result":"result","Comments":"comments","Test ID":"test_id",
  "功耗":"power_w","散热能力 Front":"front_dissipation","散热能力 Back":"back_dissipation","折合3.7W Front":"front_at_3_7w","折合3.7W Back":"back_at_3_7w","TPE@45℃":"tpe_at_45c","TPE@41℃":"tpe_at_41c",
  "Product type":"product_type","Wired or Wireless":"charging_mode","Charging Power(W)":"charging_power_w","Battery type":"battery_type","Capacity(mAh)":"capacity_mah","15min":"charge_at_15min","30min":"charge_at_30min","50% time(min)":"time_to_50pct_min","10%~80% time(min)":"time_10_to_80pct_min","UI 100% Charge Time(min)":"ui_full_charge_min","Maximum Current Duration(min)":"max_current_duration_min",
  "Items":"item","Battery capacity(mAh)":"battery_capacity_mah","Charging Rate(mA)":"charging_rate_ma","5 min charging capacity（UI）":"ui_charge_at_5min","15mins charging capacity（UI）":"ui_charge_at_15min","30mins charging capacity（UI）":"ui_charge_at_30min","Full Charging time(UI)":"ui_full_charge_time",
};
export function bbFieldKey(label:string) {
  if(!Object.hasOwn(keys,label))throw new Error("Unknown BB source field: verify the migration mapping.");
  return keys[label];
}
export const BB_FIELD_HEADERS=["table_name","field_key","display_name"];
export function bbTableView(table:string,values:string[][],dictionary:string[][]){
  if(JSON.stringify(dictionary[0])!==JSON.stringify(BB_FIELD_HEADERS))throw new Error("Invalid BB field dictionary.");
  const fields=dictionary.slice(1).filter(row=>row[0]===table);
  const physical=values[0]??[],fieldKeys=physical.slice(0,-1);
  if(physical.at(-1)!=="record_id"||!fieldKeys.length||new Set(physical).size!==physical.length||fields.length!==fieldKeys.length)throw new Error("Invalid BB database schema.");
  const headers=fieldKeys.map(k=>fields.find(r=>r[1]===k)?.[2]);
  if(!headers.every((h):h is string=>!!h)||new Set(headers).size!==headers.length)throw new Error("Invalid BB field labels.");
  const records=values.slice(1),recordIds=records.map(r=>r[fieldKeys.length]);
  if(recordIds.some(id=>!id)||new Set(recordIds).size!==recordIds.length||records.some(r=>r.length!==physical.length))throw new Error("Invalid BB record identifiers.");
  return {sheet:table,headers,rows:records.map(r=>r.slice(0,-1)),recordIds,hasHeaderRow:true};
}
