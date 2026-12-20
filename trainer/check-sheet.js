export function checkSheet(body,kit){
 body.replaceChildren();
 for(const line of kit.checks){
  const row=body.insertRow();
  row.classList.toggle('violation',!!line.issue);
  for(const value of [line.label,line.value,line.limit,line.section])row.insertCell().textContent=value;
 }
}
