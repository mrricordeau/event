$(function () {
  const LS_KEY = "em_events_v1";
  let events = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
  let eventToDelete = null;
  let editingEventId = null;
  let DEFAULT_IMAGES = [];

  // Charger la liste JSON des images par défaut
  $.getJSON("assets/img/default-event-illustration/list.json", function(data){
    DEFAULT_IMAGES = data.map(f => `assets/img/default-event-illustration/${f}`);
    renderEvents();
  });

  const save = () => localStorage.setItem(LS_KEY, JSON.stringify(events));
  const uid = (p = "") => p + Date.now().toString(36) + Math.random().toString(36).substr(2, 5);

  const escapeHtml = s => !s ? "" : String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  const formatDate = iso => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear().toString().slice(-2);
    return `${day}/${month}/${year}`;
  };

  const showAlert = (type, msg, time = 3000) => {
    const id = uid("a_");
    $("#alerts").append(`
      <div id="${id}" class="alert alert-${type} alert-dismissible fade show" role="alert">
        ${msg}
        <button type="button" class="close" data-dismiss="alert">&times;</button>
      </div>`);
    if (time) setTimeout(() => $(`#${id}`).alert("close"), time);
  };

  function renderEvents() {
    const $row = $("#eventsRow").empty();
    if (!events.length) return $("#emptyState").show();
    $("#emptyState").hide();

    events.slice().reverse().forEach((ev,i)=>{
      const totalTickets = (ev.tickets||[]).reduce((a,t)=>a+(t.qty||0),0);
      const totalRevenue = (ev.tickets||[]).reduce((a,t)=>a+(t.qty||0)*(t.price||0),0);
      const locationHtml = ev.address ? `${escapeHtml(ev.place)} (${escapeHtml(ev.address)})` : escapeHtml(ev.place);
      const imgSrc = ev.image || (DEFAULT_IMAGES.length ? DEFAULT_IMAGES[Math.floor(Math.random()*DEFAULT_IMAGES.length)] : "");

      const html = `
      <div class="col-md-4 mb-4">
        <div class="card event-card" data-id="${ev.id}">
          <img src="${imgSrc}" class="card-img-top">
          <div class="card-body d-flex flex-column">
            <h5 class="mb-2">${escapeHtml(ev.name)}</h5>
            <div class="mb-2 text-muted-small">
              <i class="far fa-calendar-alt mr-1 text-primary"></i>${formatDate(ev.date)}<br>
              <i class="fas fa-map-marker-alt mr-1 text-danger"></i>${locationHtml}
            </div>
            ${ev.desc ? `<p class="text-muted mb-3 flex-grow-1">${escapeHtml(ev.desc)}</p>` : `<p class="text-muted mb-3 flex-grow-1"><em>Aucune description</em></p>`}
            <div class="d-flex justify-content-between align-items-center mt-auto pt-2 border-top">
              <div class="badges-wrapper">
                <span class="badge-ticket"><i class="fas fa-ticket-alt"></i> ${totalTickets}</span>
                <span class="badge-revenue"><i class="fas fa-wallet"></i> ${totalRevenue} Ar</span>
              </div>
              <div>
                <button class="btn btn-sm btn-outline-secondary btn-edit" data-id="${ev.id}"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-outline-danger btn-delete" data-id="${ev.id}" data-name="${escapeHtml(ev.name)}"><i class="fas fa-trash-alt"></i></button>
                <a class="btn btn-sm btn-primary ml-1" href="event-details.html?eventId=${ev.id}"><i class="fas fa-arrow-right"></i></a>
              </div>
            </div>
            <div class="text-right mt-2" style="font-size:0.75rem; color:#888;">Créé le : ${formatDate(ev.createdAt)}</div>
          </div>
        </div>
      </div>`;

      const $card = $(html).appendTo($row);
      setTimeout(()=>$card.addClass("visible"),100*i);
    });
  }

  // Carte cliquable
  $(document).on("click",".event-card",function(e){
    if($(e.target).closest("button,a").length) return;
    window.location.href = `event-details.html?eventId=${$(this).data("id")}`;
  });

  // ✅ Cropper.js
  let cropper = null;
  let activeInput = null;
  let activePreview = null;

  function openCropperModal(file, inputSelector, previewSelector) {
    const reader = new FileReader();
    reader.onload = function (e) {
      $("#cropperImage").attr("src", e.target.result);
      $("#cropperModal").modal("show");
      activeInput = inputSelector;
      activePreview = previewSelector;
    };
    reader.readAsDataURL(file);
  }

  $("#cropperModal").on("shown.bs.modal", function () {
    const image = document.getElementById("cropperImage");
    cropper = new Cropper(image, {
      aspectRatio: 1,
      viewMode: 1,
      autoCropArea: 1,
      responsive: true,
      background: false,
      movable: true,
      zoomable: true,
      rotatable: true,
      scalable: true,
    });
  });

  $("#cropperModal").on("hidden.bs.modal", function () {
    if (cropper) {
      cropper.destroy();
      cropper = null;
    }
  });

  $("#zoomIn").click(() => cropper && cropper.zoom(0.1));
  $("#zoomOut").click(() => cropper && cropper.zoom(-0.1));
  $("#rotateLeft").click(() => cropper && cropper.rotate(-90));
  $("#rotateRight").click(() => cropper && cropper.rotate(90));

  $("#cropAndSave").click(() => {
    if (!cropper) return;
    const canvas = cropper.getCroppedCanvas({ width: 480, height: 480 });
    const dataURL = canvas.toDataURL("image/png");

    // Mettre à jour la prévisualisation et stocker le DataURL
    $(activePreview).attr("src", dataURL).show().data("croppedData", dataURL);
    $(activeInput).data("croppedData", dataURL);

    $("#cropperModal").modal("hide");
  });

  // Gestion du changement d'image
  $(document).on("change", "#evImage, #editEvImage", function () {
    const file = this.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("Veuillez sélectionner une image valide.");
      return;
    }
    openCropperModal(file, `#${this.id}`, this.id === "evImage" ? "#createEvImagePreview" : "#editEvImagePreview");
  });

  // Création / Modification
  function handleEventForm(formId, previewSelector, fileInputId, isEdit = false) {
    $(formId).on("submit", function(e){
      e.preventDefault();
      const name = $(`${formId} ${isEdit ? "#editEvName" : "#evName"}`).val().trim();
      const date = $(`${formId} ${isEdit ? "#editEvDate" : "#evDate"}`).val();
      const place = $(`${formId} ${isEdit ? "#editEvPlace" : "#evPlace"}`).val().trim();
      const address = $(`${formId} ${isEdit ? "#editEvAddress" : "#evAddress"}`).val().trim();
      const desc = $(`${formId} ${isEdit ? "#editEvDesc" : "#evDesc"}`).val().trim();
      const createdAt = new Date().toISOString();

      if (!name || !date || !place) return showAlert("warning","Veuillez remplir tous les champs obligatoires.");

      const fileInput = $(fileInputId)[0];
      const croppedData = $(previewSelector).data("croppedData");

      const saveEvent = (imageData) => {
        if (isEdit && editingEventId) {
          let ev = events.find(e => e.id === editingEventId);
          if (ev) {
            ev.name = name; ev.date = date; ev.place = place; ev.address = address; ev.desc = desc;
            if (imageData) ev.image = imageData;
            save(); renderEvents();
            showAlert("success","Événement modifié avec succès !");
            editingEventId = null;
            $("#modalEditEvent").modal("hide");
          }
        } else {
          events.push({id:uid("ev_"),name,date,place,address,desc,createdAt,image:imageData||null,tickets:[],entries:[]});
          save(); renderEvents();
          showAlert("success","Événement créé avec succès !");
          $("#modalCreateEvent").modal("hide");
          $(formId)[0].reset();
        }
      };

      if (croppedData) saveEvent(croppedData);
      else if(fileInput.files && fileInput.files[0]){
        const reader = new FileReader();
        reader.onload = e => saveEvent(e.target.result);
        reader.readAsDataURL(fileInput.files[0]);
      } else saveEvent(null);
    });
  }

  handleEventForm("#formCreateEvent", "#createEvImagePreview", "#evImage");
  handleEventForm("#formEditEvent", "#editEvImagePreview", "#editEvImage", true);

  // Suppression
  $(document).on("click",".btn-delete",function(){
    eventToDelete=$(this).data("id");
    $("#deleteEventName").text($(this).data("name"));
    $("#modalDeleteEvent").modal("show");
  });

  $("#confirmDeleteBtn").on("click",function(){
    if(!eventToDelete) return;
    events = events.filter(e=>e.id!==eventToDelete);
    save(); renderEvents(); $("#modalDeleteEvent").modal("hide"); showAlert("info","Événement supprimé.");
    eventToDelete = null;
  });

  // Édition
  $(document).on("click",".btn-edit",function(e){
    e.stopPropagation();
    const id = $(this).data("id");
    const ev = events.find(e => e.id === id);
    if(!ev) return;

    editingEventId = id;
    $("#editEvName").val(ev.name);
    $("#editEvDate").val(ev.date);
    $("#editEvPlace").val(ev.place);
    $("#editEvAddress").val(ev.address);
    $("#editEvDesc").val(ev.desc);
    $("#editEvImagePreview").attr("src", ev.image || (DEFAULT_IMAGES.length ? DEFAULT_IMAGES[Math.floor(Math.random()*DEFAULT_IMAGES.length)] : "")).show().removeData("croppedData");
    $("#editEvImage").val("");
    $("#modalEditEvent").modal("show");
  });

  // Datepicker
  function initDatePickers() {
    $(".daterange").daterangepicker({
      singleDatePicker: true,
      showDropdowns: true,
      autoUpdateInput: false,
      autoApply: true,
      locale: {
        format: "DD/MM/YYYY",
        applyLabel: "Appliquer",
        cancelLabel: "Annuler",
        daysOfWeek: ["Di","Lu","Ma","Me","Je","Ve","Sa"],
        monthNames: ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"],
        firstDay: 1
      }
    }).on('apply.daterangepicker', function(ev, picker) {
      $(this).val(picker.startDate.format('DD/MM/YYYY'));
    });
  }

  // Custom file input
  $(document).on("change", ".custom-file-input", function() {
    const fileName = $(this).val().split("\\").pop();
    $(this).siblings(".custom-file-label").addClass("selected").html(fileName || "Aucun fichier sélectionné");
  });

  // Reset modals
  $('#modalCreateEvent, #modalEditEvent').on('hidden.bs.modal', function(){
    $(this).find(".custom-file-label").html("Aucun fichier sélectionné");
    $(this).find("img[id$='Preview']").hide().attr("src", "").removeData("croppedData");
    $(this).find("input[type=file]").val("").removeData("croppedData");
  });

  $(document).ready(() => { initDatePickers(); renderEvents(); });
});
