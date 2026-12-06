import { api } from "../api.js?v=1.3";
import {
  createFieldGroup,
  createFieldId,
} from "../components/formField.js?v=1.3";

export async function mountDonationsPanel(root, { notify }) {
  const state = {
    sha: null,
    items: [],
  };

  const card = document.createElement("section");
  card.className = "card";
  const loadingMsg = document.createElement("p");
  loadingMsg.className = "textSecondary";
  loadingMsg.textContent = "Cargando historial de donaciones…";
  card.replaceChildren(loadingMsg);
  root.replaceChildren(card);

  async function load() {
    const data = await api.getDonations();
    state.sha = data.sha;
    state.items = Array.isArray(data.historialDonaciones)
      ? data.historialDonaciones
      : [];
    render();
  }

  function render(focusTarget = null) {
    card.replaceChildren();

    const header = document.createElement("div");
    header.className = "donationsHeader";

    const titleWrap = document.createElement("div");
    const h1 = document.createElement("h1");
    h1.className = "donationsTitle";
    h1.id = createFieldId("donations-title");
    h1.textContent = "Historial de Donaciones";
    const sub = document.createElement("p");
    sub.className = "textSecondary donationsSubtitle";
    sub.textContent = "Edita las entradas de content/donaciones/_index.md.";
    titleWrap.append(h1, sub);

    const actions = document.createElement("div");
    actions.className = "donationsHeaderActions";

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "btn pressable";
    addBtn.textContent = "+ Nueva donación";
    addBtn.addEventListener("click", () => {
      const hadFocus = document.activeElement === addBtn;
      state.items.unshift({
        monto: "$5,00 USD",
        fecha: new Date().toISOString().slice(0, 10),
        mensaje: "",
      });
      render(hadFocus ? { type: "add" } : null);
    });

    actions.append(addBtn);
    header.append(titleWrap, actions);
    card.appendChild(header);

    const list = document.createElement("form");
    list.className = "donationsList";
    list.noValidate = true;
    list.setAttribute("aria-labelledby", h1.id);
    list.addEventListener("submit", (event) => event.preventDefault());

    if (state.items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "textMuted";
      empty.textContent = "No hay donaciones registradas.";
      list.appendChild(empty);
    }

    const rowControls = [];
    state.items.forEach((item, idx) => {
      const row = document.createElement("div");
      row.className = "donationRow";

      const top = document.createElement("div");
      top.className = "donationRowTop";

      const montoInp = document.createElement("input");
      montoInp.type = "text";
      montoInp.className = "input inputMono";
      montoInp.value = item.monto || "";
      montoInp.placeholder = "$5,00 USD";
      montoInp.addEventListener("input", () => {
        item.monto = montoInp.value;
      });
      const montoGrp = createFieldGroup(
        "Monto",
        montoInp,
        createFieldId("donation-amount"),
      );

      const fechaInp = document.createElement("input");
      fechaInp.type = "date";
      fechaInp.className = "input inputMono";
      fechaInp.value = item.fecha || "";
      fechaInp.addEventListener("input", () => {
        item.fecha = fechaInp.value;
      });
      const fechaGrp = createFieldGroup(
        "Fecha",
        fechaInp,
        createFieldId("donation-date"),
      );

      const rowBtns = document.createElement("div");
      rowBtns.className = "donationActions";

      const upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.className = "btn btnSm";
      upBtn.textContent = "↑";
      upBtn.disabled = idx === 0;
      upBtn.setAttribute("aria-label", `Subir donación ${idx + 1}`);
      upBtn.addEventListener("click", () => {
        const hadFocus = document.activeElement === upBtn;
        [state.items[idx - 1], state.items[idx]] = [
          state.items[idx],
          state.items[idx - 1],
        ];
        render(hadFocus ? { type: "moveUp", idx: idx - 1 } : null);
      });

      const downBtn = document.createElement("button");
      downBtn.type = "button";
      downBtn.className = "btn btnSm";
      downBtn.textContent = "↓";
      downBtn.disabled = idx === state.items.length - 1;
      downBtn.setAttribute("aria-label", `Bajar donación ${idx + 1}`);
      downBtn.addEventListener("click", () => {
        const hadFocus = document.activeElement === downBtn;
        [state.items[idx + 1], state.items[idx]] = [
          state.items[idx],
          state.items[idx + 1],
        ];
        render(hadFocus ? { type: "moveDown", idx: idx + 1 } : null);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btnSm btnDanger";
      delBtn.textContent = "Eliminar";
      delBtn.setAttribute("aria-label", `Eliminar donación ${idx + 1}`);
      delBtn.addEventListener("click", () => {
        const hadFocus = document.activeElement === delBtn;
        state.items.splice(idx, 1);
        render(hadFocus ? { type: "delete", idx } : null);
      });

      rowControls.push({ upBtn, downBtn, delBtn });
      rowBtns.append(upBtn, downBtn, delBtn);
      top.append(montoGrp, fechaGrp, rowBtns);

      const msgInp = document.createElement("input");
      msgInp.type = "text";
      msgInp.className = "input";
      msgInp.value = item.mensaje || "";
      msgInp.placeholder = "Mensaje de agradecimiento…";
      msgInp.addEventListener("input", () => {
        item.mensaje = msgInp.value;
      });
      const msgGrp = createFieldGroup(
        "Mensaje (opcional)",
        msgInp,
        createFieldId("donation-message"),
      );

      row.append(top, msgGrp);
      list.appendChild(row);
    });

    card.appendChild(list);

    const saveBar = document.createElement("div");
    saveBar.className = "stickySaveBar";
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "btn btnPrimary pressable";
    saveBtn.textContent = "Guardar en GitHub";
    saveBtn.addEventListener("click", async () => {
      const hadFocus = document.activeElement === saveBtn;
      saveBtn.disabled = true;
      saveBtn.setAttribute("aria-busy", "true");
      saveBtn.textContent = "Guardando…";
      try {
        const res = await api.updateDonations({
          sha: state.sha,
          historialDonaciones: state.items,
        });
        state.sha = res.sha;
        notify("Historial de donaciones actualizado.", "success");
      } catch (err) {
        notify(err.message || "Error al guardar donaciones.", "error");
      } finally {
        saveBtn.disabled = false;
        saveBtn.removeAttribute("aria-busy");
        saveBtn.textContent = "Guardar en GitHub";
        if (
          hadFocus &&
          (!document.activeElement || document.activeElement === document.body)
        ) {
          saveBtn.focus({ preventScroll: true });
        }
      }
    });
    saveBar.appendChild(saveBtn);
    card.appendChild(saveBar);

    if (focusTarget) {
      let targetEl = null;
      if (focusTarget.type === "add") {
        targetEl = addBtn;
      } else if (focusTarget.type === "moveUp") {
        const rowCtrl = rowControls[focusTarget.idx];
        targetEl =
          rowCtrl &&
          (!rowCtrl.upBtn.disabled ? rowCtrl.upBtn : rowCtrl.downBtn);
      } else if (focusTarget.type === "moveDown") {
        const rowCtrl = rowControls[focusTarget.idx];
        targetEl =
          rowCtrl &&
          (!rowCtrl.downBtn.disabled ? rowCtrl.downBtn : rowCtrl.upBtn);
      } else if (focusTarget.type === "delete") {
        if (rowControls.length > 0) {
          targetEl =
            rowControls[Math.min(focusTarget.idx, rowControls.length - 1)]
              .delBtn;
        } else {
          targetEl = addBtn;
        }
      }
      targetEl?.focus({ preventScroll: true });
    }
  }

  await load();
}
