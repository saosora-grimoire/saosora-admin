import { api } from "../api.js?v=1.3";

export async function mountDonationsPanel(root, { notify }) {
  const state = {
    sha: null,
    items: [],
  };

  root.innerHTML = "";
  const card = document.createElement("section");
  card.className = "card";
  card.innerHTML = '<p class="textSecondary">Cargando historial de donaciones…</p>';
  root.appendChild(card);

  async function load() {
    const data = await api.getDonations();
    state.sha = data.sha;
    state.items = Array.isArray(data.historialDonaciones) ? data.historialDonaciones : [];
    render();
  }

  function render() {
    card.innerHTML = "";

    const header = document.createElement("div");
    header.className = "donationsHeader";

    const titleWrap = document.createElement("div");
    const h1 = document.createElement("h1");
    h1.style.fontSize = "var(--textXl)";
    h1.textContent = "Historial de Donaciones";
    const sub = document.createElement("p");
    sub.className = "textSecondary";
    sub.style.fontSize = "var(--textSm)";
    sub.textContent = "Edita las entradas de content/donaciones/_index.md.";
    titleWrap.append(h1, sub);

    const actions = document.createElement("div");
    actions.className = "donationsHeaderActions";

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "btn pressable";
    addBtn.textContent = "+ Nueva donación";
    addBtn.addEventListener("click", () => {
      state.items.unshift({
        monto: "$5,00 USD",
        fecha: new Date().toISOString().slice(0, 10),
        mensaje: "",
      });
      render();
    });

    actions.append(addBtn);
    header.append(titleWrap, actions);
    card.appendChild(header);

    const list = document.createElement("div");
    list.className = "donationsList";

    if (state.items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "textMuted";
      empty.textContent = "No hay donaciones registradas.";
      list.appendChild(empty);
    }

    state.items.forEach((item, idx) => {
      const row = document.createElement("div");
      row.className = "donationRow";

      const top = document.createElement("div");
      top.className = "donationRowTop";

      const montoGrp = document.createElement("div");
      montoGrp.className = "fieldGroup";
      montoGrp.innerHTML = '<label class="fieldLabel">Monto</label>';
      const montoInp = document.createElement("input");
      montoInp.type = "text";
      montoInp.className = "input inputMono";
      montoInp.value = item.monto || "";
      montoInp.placeholder = "$5,00 USD";
      montoInp.addEventListener("input", () => {
        item.monto = montoInp.value;
      });
      montoGrp.appendChild(montoInp);

      const fechaGrp = document.createElement("div");
      fechaGrp.className = "fieldGroup";
      fechaGrp.innerHTML = '<label class="fieldLabel">Fecha</label>';
      const fechaInp = document.createElement("input");
      fechaInp.type = "date";
      fechaInp.className = "input inputMono";
      fechaInp.value = item.fecha || "";
      fechaInp.addEventListener("input", () => {
        item.fecha = fechaInp.value;
      });
      fechaGrp.appendChild(fechaInp);

      const rowBtns = document.createElement("div");
      rowBtns.className = "donationActions";

      const upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.className = "btn btnSm";
      upBtn.textContent = "↑";
      upBtn.disabled = idx === 0;
      upBtn.title = "Subir";
      upBtn.addEventListener("click", () => {
        [state.items[idx - 1], state.items[idx]] = [state.items[idx], state.items[idx - 1]];
        render();
      });

      const downBtn = document.createElement("button");
      downBtn.type = "button";
      downBtn.className = "btn btnSm";
      downBtn.textContent = "↓";
      downBtn.disabled = idx === state.items.length - 1;
      downBtn.title = "Bajar";
      downBtn.addEventListener("click", () => {
        [state.items[idx + 1], state.items[idx]] = [state.items[idx], state.items[idx + 1]];
        render();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btnSm btnDanger";
      delBtn.textContent = "Eliminar";
      delBtn.addEventListener("click", () => {
        state.items.splice(idx, 1);
        render();
      });

      rowBtns.append(upBtn, downBtn, delBtn);
      top.append(montoGrp, fechaGrp, rowBtns);

      const msgGrp = document.createElement("div");
      msgGrp.className = "fieldGroup";
      msgGrp.innerHTML = '<label class="fieldLabel">Mensaje (opcional)</label>';
      const msgInp = document.createElement("input");
      msgInp.type = "text";
      msgInp.className = "input";
      msgInp.value = item.mensaje || "";
      msgInp.placeholder = "Mensaje de agradecimiento…";
      msgInp.addEventListener("input", () => {
        item.mensaje = msgInp.value;
      });
      msgGrp.appendChild(msgInp);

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
      saveBtn.disabled = true;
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
        saveBtn.textContent = "Guardar en GitHub";
      }
    });
    saveBar.appendChild(saveBtn);
    card.appendChild(saveBar);
  }

  await load();
}
