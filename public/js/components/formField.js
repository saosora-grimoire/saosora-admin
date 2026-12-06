let fieldIdSeq = 0;

export function createFieldId(prefix = "field") {
  fieldIdSeq += 1;
  return `${prefix}-${fieldIdSeq}`;
}

export function createFieldGroup(labelText, control, id = createFieldId()) {
  control.id = id;
  const group = document.createElement("div");
  group.className = "fieldGroup";
  const label = document.createElement("label");
  label.className = "fieldLabel";
  label.htmlFor = id;
  label.textContent = labelText;
  group.append(label, control);
  return group;
}
