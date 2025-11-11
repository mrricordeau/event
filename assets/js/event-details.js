$(function() {
  const LS_KEY = "em_events_v1";

  // Helpers
  const qs = name => new URLSearchParams(location.search).get(name);
  const uid = (p = "") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const escapeHtml = s => !s && s !== 0 ? "" : String(s).replace(/[&<>]/g, t => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[t]));
  const fmtNb = n => Number(n || 0).toLocaleString("fr-FR");
  const fmtPrice = n => `${fmtNb(n)} Ar`;
  const fmtDate = d => { if (!d) return ""; const dt = new Date(d); return isNaN(dt) ? d : dt.toLocaleDateString('fr-FR'); };

  // Générateur de numéro T + 9 chiffres unique
  const generateTicketNumber = () => {
    return 'T' + Math.floor(100000000 + Math.random() * 900000000);
  };

  // Charger événements
  let events = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
  const eventId = qs("eventId");
  if (!eventId) { alert("Aucun eventId fourni."); location.href = "index.html"; return; }
  let event = events.find(e => e.id === eventId);
  if (!event) { alert("Événement introuvable."); location.href = "index.html"; return; }
  event.tickets = event.tickets || [];

  // Charger liste d'images par défaut
  let DEFAULT_IMAGES = [];
  $.getJSON("assets/img/default-event-illustration/list.json", function(data){
    DEFAULT_IMAGES = data.map(f => `assets/img/default-event-illustration/${f}`);
    renderEventHeader();
  }).fail(function() {
    DEFAULT_IMAGES = ["assets/img/default-event.jpg"];
    renderEventHeader();
  });

  // Affichage image, nom, date, lieu, description
  function renderEventHeader() {
    $("#evName").text(event.name);
    $("#evMeta").text(`${fmtDate(event.date)} — ${escapeHtml(event.place || "")}`);
    $("#evDescription").html(event.description || "<p class='text-muted'>Pas de description.</p>");
    
    let imgSrc = event.image;
    if (!imgSrc) {
      imgSrc = DEFAULT_IMAGES[Math.floor(Math.random() * DEFAULT_IMAGES.length)];
    }
    $("#evImage").attr("src", imgSrc).on("error", function() {
      const fallback = DEFAULT_IMAGES[Math.floor(Math.random() * DEFAULT_IMAGES.length)];
      $(this).attr("src", fallback);
    });
  }

  // === Alertes ===
  const showAlert = (type, msg, t = 3000) => {
    const id = uid("a_");
    $("#alerts").append(`<div id="${id}" class="alert alert-${type} alert-dismissible fade show">${escapeHtml(msg)}
      <button class="close" data-dismiss="alert">&times;</button></div>`);
    if (t) setTimeout(() => $("#" + id).alert('close'), t);
  };

  // === Statistiques ===
  const computeStats = () => {
    let total = 0, used = 0, revenue = 0;
    event.tickets.forEach(cat => {
      const catTotal = (cat.tickets || []).length;
      const catUsed = (cat.tickets || []).filter(t => t.used).length;
      total += catTotal; used += catUsed; revenue += (cat.price || 0) * catTotal;
    });
    $("#statTotal").text(fmtNb(total));
    $("#statUsed").text(fmtNb(used));
    $("#statRemain").text(fmtNb(total - used));
    $("#statRevenue").text(fmtPrice(revenue));
  };

  // === Rendu des catégories ===
  const renderCategories = () => {
    const $c = $("#categoriesList").empty();
    if (!event.tickets.length) { $c.html(`<p class="text-muted">Aucune catégorie.</p>`); computeStats(); return; }
    event.tickets.forEach(cat => {
      const total = (cat.tickets || []).length;
      const used = (cat.tickets || []).filter(t => t.used).length;
      const card = $(`<div class="card mb-2 shadow-sm">
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-center">
            <div>
              <h6 class="mb-1">${escapeHtml(cat.type)}</h6>
              <div class="text-muted small">Prix : ${fmtPrice(cat.price)}</div>
            </div>
            <div class="text-right text-muted small">${fmtNb(used)} / ${fmtNb(total)} utilisés</div>
          </div>
          <div class="mt-2">
            <button class="btn btn-sm btn-outline-success btn-gen-more" data-id="${cat.id}">➕ Générer</button>
            <button class="btn btn-sm btn-outline-info btn-preview-cat" data-id="${cat.id}">👁️ Aperçu</button>
            <button class="btn btn-sm btn-outline-secondary btn-print-cat" data-id="${cat.id}">🖨️ Imprimer</button>
            <button class="btn btn-sm btn-outline-warning btn-edit-cat" data-id="${cat.id}">✏️ Modifier</button>
            <button class="btn btn-sm btn-outline-danger btn-del-cat" data-id="${cat.id}">🗑️ Suppr</button>
          </div>
        </div>
      </div>`);
      $c.append(card);
    });
    computeStats();
  };

  const persistAndRender = (msg) => {
    const idx = events.findIndex(e => e.id === event.id);
    if (idx >= 0) events[idx] = event;
    localStorage.setItem(LS_KEY, JSON.stringify(events));
    renderCategories();
    if (msg) showAlert("success", msg);
  };

  // === Ajouter Catégorie ===
  $("#formAddCategory").on("submit", e => {
    e.preventDefault();
    const type = $("#catType").val().trim();
    const price = parseFloat($("#catPrice").val()) || 0;
    const qty = parseInt($("#catQty").val()) || 0;
    if (!type) return showAlert("warning", "Type manquant");
    const cat = { id: uid("cat_"), type, price, tickets: [] };
    for (let i = 0; i < qty; i++) {
      const tId = uid("tk_");
      const number = generateTicketNumber();
      const qr = btoa(`${event.id}|${cat.id}|${tId}|${number}`);
      cat.tickets.push({ id: tId, qr, used: false, number });
    }
    event.tickets.push(cat);
    $("#modalAddCategory").modal('hide');
    $("#formAddCategory")[0].reset();
    persistAndRender("Catégorie ajoutée.");
  });

  // === Génération de Tickets ===
  $("#modalGenerate").on("show.bs.modal", function() {
    const $list = $("#generateCategoriesList").empty();
    if (!event.tickets.length) { $list.html('<p class="text-muted">Aucune catégorie disponible.</p>'); return; }
    event.tickets.forEach(cat => {
      const row = $(`<div class="form-row align-items-center mb-2">
        <div class="col-auto"><input type="checkbox" class="gen-check" data-id="${cat.id}" id="chk-${cat.id}"></div>
        <div class="col"><label for="chk-${cat.id}" class="mb-0">${cat.type} — ${fmtPrice(cat.price)}</label></div>
        <div class="col-auto"><input type="number" class="form-control form-control-sm gen-qty" data-id="${cat.id}" min="0" value="0" style="width:80px;"></div>
      </div>`);
      $list.append(row);
    });
  });

  $("#formGenerate").on("submit", e => {
    e.preventDefault();
    const selections = [];
    $(".gen-check:checked").each(function() {
      const id = $(this).data("id");
      const qty = parseInt($(`.gen-qty[data-id='${id}']`).val()) || 0;
      if (qty > 0) selections.push({ id, qty });
    });
    if (!selections.length) return showAlert("warning", "Sélectionne une catégorie avec quantité > 0.");
    selections.forEach(sel => {
      const cat = event.tickets.find(c => c.id === sel.id);
      if (!cat) return;
      for (let i = 0; i < sel.qty; i++) {
        const tId = uid("tk_");
        const number = generateTicketNumber();
        const qr = btoa(`${event.id}|${cat.id}|${tId}|${number}`);
        cat.tickets.push({ id: tId, qr, used: false, number });
      }
    });
    $("#modalGenerate").modal("hide");
    persistAndRender("Tickets générés avec succès.");
  });

  // === Génération rapide "➕ Générer" ===
  let quickGenCatId = null;
  $(document).on("click", ".btn-gen-more", function() {
    quickGenCatId = $(this).data("id");
    const cat = event.tickets.find(c => c.id === quickGenCatId);
    if (!cat) return showAlert("warning", "Catégorie introuvable.");
    $("#quickCatName").text(`Catégorie : ${cat.type} — ${fmtPrice(cat.price)}`);
    $("#quickQty").val("");
    $("#modalQuickGenerate").modal("show");
  });

  $("#formQuickGenerate").on("submit", function(e) {
    e.preventDefault();
    const qty = parseInt($("#quickQty").val());
    if (!quickGenCatId || isNaN(qty) || qty <= 0) return showAlert("warning", "Quantité invalide.");
    const cat = event.tickets.find(c => c.id === quickGenCatId);
    if (!cat) return;
    for (let i = 0; i < qty; i++) {
      const tId = uid("tk_");
      const number = generateTicketNumber();
      const qr = btoa(`${event.id}|${cat.id}|${tId}|${number}`);
      cat.tickets.push({ id: tId, qr, used: false, number });
    }
    $("#modalQuickGenerate").modal("hide");
    persistAndRender(`${fmtNb(qty)} ticket(s) généré(s) pour ${cat.type}.`);
  });

  // === Supprimer Catégorie ===
  let catToDelete = null;
  $(document).on("click", ".btn-del-cat", function() {
    catToDelete = $(this).data("id");
    $("#modalConfirmDelete").modal("show");
  });
  $("#btnConfirmDelete").on("click", function() {
    if (!catToDelete) return;
    event.tickets = event.tickets.filter(c => c.id !== catToDelete);
    $("#modalConfirmDelete").modal("hide");
    persistAndRender("Catégorie supprimée.");
  });

  // === Modifier Catégorie ===
  let editCatId = null;
  $(document).on("click", ".btn-edit-cat", function() {
    editCatId = $(this).data("id");
    const cat = event.tickets.find(c => c.id === editCatId);
    if (!cat) return showAlert("warning", "Catégorie introuvable.");
    $("#editCatType").val(cat.type);
    $("#editCatPrice").val(cat.price);
    $("#editCatQty").val(cat.tickets.length);
    $("#modalEditCategory").modal("show");
  });

  $("#formEditCategory").on("submit", function(e) {
    e.preventDefault();
    if (!editCatId) return;
    const cat = event.tickets.find(c => c.id === editCatId);
    if (!cat) return showAlert("warning", "Catégorie introuvable.");
    const newType = $("#editCatType").val().trim();
    const newPrice = parseFloat($("#editCatPrice").val()) || 0;
    const newQty = parseInt($("#editCatQty").val()) || 0;
    if (!newType || newQty < 1) return showAlert("warning", "Données invalides.");

    // Mettre à jour type et prix
    cat.type = newType;
    cat.price = newPrice;

    // Ajuster nombre de tickets
    const diff = newQty - cat.tickets.length;
    if (diff > 0) {
      for (let i = 0; i < diff; i++) {
        const tId = uid("tk_");
        const number = generateTicketNumber();
        const qr = btoa(`${event.id}|${cat.id}|${tId}|${number}`);
        cat.tickets.push({ id: tId, qr, used: false, number });
      }
    } else if (diff < 0) {
      let toRemove = -diff;
      for (let i = cat.tickets.length - 1; i >= 0 && toRemove > 0; i--) {
        if (!cat.tickets[i].used) {
          cat.tickets.splice(i, 1);
          toRemove--;
        }
      }
    }

    $("#modalEditCategory").modal("hide");
    persistAndRender("Catégorie modifiée avec succès.");
  });

  // === Réinitialiser ===
  $("#btnReset").on("click", function() { $("#modalReset").modal("show"); });
  $("#btnConfirmReset").on("click", function() {
    event.tickets = [];
    persistAndRender("Toutes les catégories et tickets ont été réinitialisés.");
    $("#modalReset").modal("hide");
  });

  // === Aperçu et Impression tickets avec ruban "Usé" et numéro ===
  // IMPORTANT: On ajoute des data-attrs pour faciliter la recherche par numéro.
  function renderTicketsWithRibbon(cat, targetId, ribbon = true) {
    return cat.tickets.map(t => `
      <div class="ticket-card" 
           data-ticket-id="${t.id}" 
           data-ticket-number="${t.number}" 
           data-ticket-used="${t.used ? '1' : '0'}"
           style="
              display:inline-block;
              position:relative;
              width:1000px;
              height:323px;
              margin:6px;
              background-image:url('assets/img/default-ticket-illustration/ticket-template-1.png');
              background-size:cover;
              border:1px solid #ccc;
              border-radius:8px;
              overflow:hidden;
          ">
        <!-- Zone du QR code -->
        <div style="
            position:absolute;
            top:50%;
            left:50%;
            transform:translate(-50%,-50%);
            width:210px;
            height:210px;
            background:white;
            border-radius:16px;
            display:flex;
            align-items:center;
            justify-content:center;
        ">
          <div id="${targetId}_${t.id}" style="width:200px;height:200px;"></div>
        </div>

        <!-- Numéro du ticket -->
        <div class="ticket-number" style="
            position:absolute;
            bottom:12px;
            left:50%;
            transform:translateX(-50%);
            font-size:24px;
            font-weight:bold;
            color:#000;
            background:rgba(255,255,255,0.7);
            padding:4px 12px;
            border-radius:8px;
            font-family:sans-serif;
        ">${t.number}</div>

        <!-- Ruban 'Usé' -->
        ${ribbon && t.used ? `<div class="ribbon-used">Usé</div>` : ""}
      </div>
    `).join("");
  }

  // CSS pour mise en évidence lors d'une recherche (ajout dynamique)
  const insertSearchStyles = () => {
    if ($("#ticket-search-styles").length) return;
    $("head").append(`
      <style id="ticket-search-styles">
        .ticket-match {
          box-shadow: 0 0 0 5px rgba(255,193,7,0.18) !important;
          transform: scale(1.01);
          transition: transform 0.15s, box-shadow 0.15s;
        }
        .ticket-hidden { display:none !important; }
        .ticket-search-result {
          margin-bottom:10px;
        }
      </style>
    `);
  };
  insertSearchStyles();

  // Render preview modal
  $(document).on("click", ".btn-preview-cat", function() {
    const id = $(this).data("id");
    const cat = event.tickets.find(c => c.id === id);
    if (!cat || !cat.tickets.length) return showAlert("info", "Aucun ticket à afficher.");
    // build body with search result placeholder
    const content = `
      <div id="ticketPreviewSearchArea" class="mb-2">
        <div id="ticketPreviewSearchResult" class="ticket-search-result"></div>
      </div>
      <div id="previewTicketsContainer">${renderTicketsWithRibbon(cat, "prev")}</div>
    `;
    $("#previewModalBody").html(content);
    $("#modalTicketPreview").modal("show");
    // generate QR codes after DOM is ready
    setTimeout(() => {
      cat.tickets.forEach(t => {
        const el = document.getElementById(`prev_${t.id}`);
        if (el && !el.innerHTML.trim()) {
          new QRCode(el, { text: t.qr, width: 200, height: 200 });
        }
      });
    }, 200);

    // bind search input specifically for this modal (the input exists in the modal header in HTML)
    // clear previous search result
    $("#modalTicketPreview #ticketSearchInput").val("");
    $("#modalTicketPreview #ticketSearchClear").data("scope", "preview");
    $("#modalTicketPreview #ticketPreviewSearchResult").html("");
  });

  // Render print modal
  $(document).on("click", ".btn-print-cat", function() {
    const id = $(this).data("id");
    const cat = event.tickets.find(c => c.id === id);
    if (!cat || !cat.tickets.length) return showAlert("info", "Aucun ticket à imprimer.");
    const content = `
      <div id="printPreviewSearchArea" class="mb-2">
        <div id="printPreviewSearchResult" class="ticket-search-result"></div>
      </div>
      <div id="printPreviewBodyInner">${renderTicketsWithRibbon(cat, "p")}</div>
    `;
    $("#printPreviewBody").html(content);
    $("#modalPrintPreview").modal("show");
    // generate QR codes after DOM is ready
    setTimeout(() => {
      cat.tickets.forEach(t => {
        const el = document.getElementById(`p_${t.id}`);
        if (el && !el.innerHTML.trim()) {
          new QRCode(el, { text: t.qr, width: 200, height: 200 });
        }
      });
    }, 200);

    // clear search input
    $("#modalPrintPreview #ticketSearchInput").val("");
    $("#modalPrintPreview #ticketSearchClear").data("scope", "print");
    $("#modalPrintPreview #printPreviewSearchResult").html("");
  });
	function showModalMessage(title, message, type = "info") {
		const headerClass = type === "success" ? "bg-success text-white"
						: type === "warning" ? "bg-warning text-dark"
						: type === "danger"  ? "bg-danger text-white"
						: "bg-info text-white";

		$("#modalMessageTitle").text(title);
		$("#modalMessageBody").html(message);
		$("#modalMessage .modal-header").attr("class", `modal-header ${headerClass}`);
		$("#modalMessage").modal("show");
	}

	// Print action — n'imprime que les tickets visibles
	$("#btnDoPrint").on("click", () => {
		const $ticketsToPrint = $("#printPreviewBodyInner .ticket-card:visible").clone();
		if (!$ticketsToPrint.length) {
			showModalMessage("Avertissement", "Aucun ticket à imprimer.", "warning");
			return;
		}

		const w = window.open("");
		w.document.write(`<html><head><title>Tickets</title></head><body style="margin:0; padding:0;">`);
		$ticketsToPrint.each(function() {
			w.document.body.appendChild(this);
		});
		w.document.write(`</body></html>`);
		w.document.close();
		setTimeout(() => w.print(), 400);
	});


  // === Recherche - comportement commun pour les deux modals ===
  // Debounce helper
  const debounce = (fn, wait=200) => {
    let t;
    return function(...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  };

  // Fonction de recherche (filtre + mise en évidence + message)
  function doTicketSearchInModal(modalSelector, containerSelector, resultAreaSelector, query) {
    const q = (query || "").toString().trim().toUpperCase();
    const $modal = $(modalSelector);
    if (!$modal.length) return;
    const $container = $modal.find(containerSelector);
    if (!$container.length) return;

    // Trouver toutes les cartes ticket à l'intérieur
    const $tickets = $container.find(".ticket-card");
    if (!$tickets.length) {
      $modal.find(resultAreaSelector).html(`<div class="text-muted small">Aucun ticket présent.</div>`);
      return;
    }

    if (!q) {
      // réafficher tous
      $tickets.removeClass("ticket-hidden ticket-match");
      $modal.find(resultAreaSelector).html("");
      return;
    }

    // filtrer
    let matches = [];
    $tickets.each(function() {
      const $t = $(this);
      const number = ($t.attr("data-ticket-number") || "").toString().toUpperCase();
      if (number.indexOf(q) !== -1) {
        matches.push($t);
        $t.removeClass("ticket-hidden").addClass("ticket-match");
      } else {
        $t.addClass("ticket-hidden").removeClass("ticket-match");
      }
    });

    // Message & scroll to first match if any
    if (!matches.length) {
      $modal.find(resultAreaSelector).html(`<div class="alert alert-warning small mb-0">Aucun ticket correspondant à <strong>${escapeHtml(query)}</strong>.</div>`);
    } else {
      const first = matches[0];
      // Mettre un message professionnel
      const number = first.attr("data-ticket-number");
      const used = first.attr("data-ticket-used") === '1';
      const ticketId = first.attr("data-ticket-id");
      // On retrouve la catégorie par recherche des parents data if necessary
      let messageHtml = '';
		if (matches.length === 1) {
		  // Afficher numéro et état utilisé/non utilisé
		  messageHtml = `
			<div class="alert alert-success small mb-0" style="display:flex; align-items:center; gap:0.6rem;">
			  <div style="font-size:1.1rem;">🔎</div>
			  <div>
				<strong>Ticket trouvé</strong> — Numéro : <strong>${escapeHtml(number)}</strong>
				${used ? `<span class="badge badge-warning ml-2" style="background-color:#ffc107;color:#111;">Déjà utilisé</span>` : `<span class="badge badge-success ml-2" style="background-color:#28a745;color:#fff;">Non utilisé</span>`}
			  </div>
			</div>
		  `;
		} else {
		  // Plusieurs tickets, afficher juste le nombre
		  messageHtml = `
			<div class="alert alert-info small mb-0">
			  🔎 ${matches.length} ticket(s) trouvé(s)
			</div>
		  `;
		}
		$modal.find(resultAreaSelector).html(messageHtml);

      // Scroll to first match (s'il est en overflow)
      const contEl = $container.get(0);
      const firstEl = first.get(0);
      if (contEl && firstEl && firstEl.scrollIntoView) {
        // Scroll en douceur dans le conteneur
        const contRect = contEl.getBoundingClientRect();
        const itemRect = firstEl.getBoundingClientRect();
        // Calculer offset relatif
        const offset = itemRect.top - contRect.top;
        $container.animate({ scrollTop: $container.scrollTop() + offset - 20 }, 300);
      }
      // Pulse visuel bref
      first.addClass("ticket-match");
      setTimeout(() => first.removeClass("ticket-match"), 2500);
    }
  }

  // Bind des événements d'input pour les deux modals en utilisant delegation
  const debouncedPreviewSearch = debounce(function(e) {
    const $input = $(this);
    const val = $input.val();
    doTicketSearchInModal("#modalTicketPreview", "#previewTicketsContainer", "#ticketPreviewSearchResult", val);
  }, 180);

  const debouncedPrintSearch = debounce(function(e) {
    const $input = $(this);
    const val = $input.val();
    doTicketSearchInModal("#modalPrintPreview", "#printPreviewBodyInner", "#printPreviewSearchResult", val);
  }, 180);

  // Les inputs #ticketSearchInput existent dans deux modals (modalTicketPreview & modalPrintPreview).
  // Bind specifically within each modal using delegation:
  $(document).on('input', '#modalTicketPreview #ticketSearchInput', debouncedPreviewSearch);
  $(document).on('input', '#modalPrintPreview #ticketSearchInput', debouncedPrintSearch);

  // Clear buttons (they also exist twice with same id; we use scoping by checking closest modal)
  $(document).on('click', '#ticketSearchClear', function() {
    const $btn = $(this);
    const $modal = $btn.closest('.modal');
    if (!$modal.length) return;
    const $input = $modal.find('#ticketSearchInput');
    $input.val('');
    // Determine which modal and container to clear
    if ($modal.is('#modalTicketPreview')) {
      doTicketSearchInModal("#modalTicketPreview", "#previewTicketsContainer", "#ticketPreviewSearchResult", "");
    } else if ($modal.is('#modalPrintPreview')) {
      doTicketSearchInModal("#modalPrintPreview", "#printPreviewBodyInner", "#printPreviewSearchResult", "");
    }
  });

  // Allow pressing Enter in the search input to trigger an exact-match highlight + show message (works in both modals)
  $(document).on('keydown', '#modalTicketPreview #ticketSearchInput', function(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = $(this).val().trim().toUpperCase();
      if (!q) return;
      // run search (debounced function already toggles)
      doTicketSearchInModal("#modalTicketPreview", "#previewTicketsContainer", "#ticketPreviewSearchResult", q);
    }
  });
  $(document).on('keydown', '#modalPrintPreview #ticketSearchInput', function(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = $(this).val().trim().toUpperCase();
      if (!q) return;
      doTicketSearchInModal("#modalPrintPreview", "#printPreviewBodyInner", "#printPreviewSearchResult", q);
    }
  });

  // === Scanner QR avec html5-qrcode ===
  let html5QrScanner = null;
  let scanningPaused = false;

  function playBeep(type = "ok") {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.value = type === "ok" ? 880 : 220;
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  }

  function verifyTicketFromQR(qrCodeMessage) {
    try {
      const decoded = atob(qrCodeMessage);
      const [evId, catId, tId, number] = decoded.split("|");

      if (evId !== event.id) {
        playBeep("err");
        $("#scanMsg").html(`<div class='alert alert-danger'>❌ Ce ticket n'appartient pas à cet événement.</div>`);
        return;
      }

      const cat = event.tickets.find(c => c.id === catId);
      if (!cat) {
        playBeep("err");
        $("#scanMsg").html(`<div class='alert alert-danger'>❌ Catégorie introuvable.</div>`);
        return;
      }

      const ticket = cat.tickets.find(t => t.id === tId);
      if (!ticket) {
        // Essayer recherche par numéro si le QR ne matche pas id (tolérance)
        const maybeByNumber = cat.tickets.find(t => t.number === number);
        if (maybeByNumber) {
          playBeep("err");
          $("#scanMsg").html(`<div class='alert alert-warning'>⚠️ Ticket trouvé par numéro mais ID différent — possible altération du QR.</div>`);
          return;
        }
        playBeep("err");
        $("#scanMsg").html(`<div class='alert alert-danger'>❌ Ticket inconnu.</div>`);
        return;
      }

      if (ticket.used) {
        playBeep("err");
        $("#scanMsg").html(`<div class='alert alert-warning'>⚠️ Ticket déjà utilisé.</div>`);
        return;
      }

      ticket.used = true;
      persistAndRender("Ticket validé !");
      localStorage.setItem(LS_KEY, JSON.stringify(events));

      playBeep("ok");
      // Affichage professionnel
      $("#scanMsg").html(`
        <div class="alert alert-success shadow-lg p-3" style="border-radius:12px; font-size:1.1rem; display:flex; align-items:center;">
          <div style="font-size:2rem; margin-right:1rem;">✅</div>
          <div>
            <strong>Ticket valide</strong><br>
            <span class="badge badge-primary" style="font-size:1rem; background-color:#007bff; padding:0.4em 0.7em; border-radius:0.5rem;">
              ${escapeHtml(cat.type)}
            </span>
            — Numéro : <strong>${ticket.number}</strong><br>
            Prix : <strong>${fmtPrice(cat.price)}</strong><br>
            Accès autorisé ✅
          </div>
        </div>
      `);
    } catch (err) {
      playBeep("err");
      $("#scanMsg").html(`<div class='alert alert-danger'>Erreur de décodage du QR.</div>`);
    }
  }

  $("#scanFloatingBtn").on("click", function() {
    $("#modalScan").modal("show");
    $("#reader").html('<div id="qr-reader" style="width:100%;"></div>');
    $("#scanMsg").html(`<div class='text-muted small'>Scanne un ticket pour vérifier sa validité...</div>`);

    html5QrScanner = new Html5Qrcode("qr-reader");
    scanningPaused = false;

    html5QrScanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 250, height: 250 } },
      qrCodeMessage => {
        if (!scanningPaused) {
          verifyTicketFromQR(qrCodeMessage);
          scanningPaused = true;
          html5QrScanner.pause();
        }
      },
      errorMessage => console.log("Scan erreur :", errorMessage)
    ).catch(err => {
      $("#scanMsg").html(`<div class='alert alert-danger'>Erreur caméra : ${err}</div>`);
    });
  });

  $(document).on("click", "#btnRescan", function() {
    if (html5QrScanner) {
      scanningPaused = false; 
      $("#scanMsg").html(`<div class='text-muted small'>Prêt à scanner un autre ticket...</div>`);
      html5QrScanner.resume();
    }
  });

  $("#btnManualScan").on("click", function() {
    const val = $("#manualScan").val().trim();
    if (!val) {
      $("#scanMsg").html(`<div class='alert alert-warning'>⚠️ Code vide</div>`);
      return;
    }
    verifyTicketFromQR(val);
  });

  $("#modalScan").on("hidden.bs.modal", function() {
    if (html5QrScanner) {
      html5QrScanner.stop().catch(() => {});
    }
  });

  // Initial render
  renderCategories();
});
