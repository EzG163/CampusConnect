// Shortcuts for selecting one element ($) or a list of elements ($$) from the page.
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
// These arrays hold the latest inventory and reservation data fetched from the server.
let resources = [];
let requests = [];
let toastTimer;

// Shared helper for calling the server API. It sends JSON and turns server errors
// into readable JavaScript errors so each form/button can show a message.
async function api(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) }
    });
  } catch (error) {
    throw new Error("Cannot reach the CampusConnect server. Make sure npm start is running, then refresh the page.");
  }
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : {};
  if (!response.ok) throw new Error(data.error || `The server returned error ${response.status}. Check the VS Code terminal for details.`);
  return data;
}
// Show a temporary notification ("toast") at the bottom of the interface.
function notify(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}
// Escape special HTML characters before inserting user/database text into HTML.
// This helps prevent entered text from being interpreted as website markup.
function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;" }[char]));
}
// Choose a small symbol based on the resource category.
function categoryIcon(category) {
  return ({ "Technology":"▣", "Classroom Supplies":"✎", "Facilities":"⌂", "Audio & Visual":"♫" })[category] || "▤";
}
// Switch between Dashboard, Inventory, and Requests without reloading the page.
function showPage(page) {
  $$(".page").forEach(el => el.classList.toggle("active-page", el.id === `page-${page}`));
  $$(".nav-item").forEach(el => el.classList.toggle("active", el.dataset.page === page));
  $("#breadcrumb-current").textContent = ({dashboard:"Overview",resources:"Resource inventory",requests:"Request management"})[page];
  $("#sidebar").classList.remove("open");
  if (page === "resources") renderResources();
  if (page === "requests") renderRequests();
}
// Fetch fresh inventory and request data, then refresh every section that displays it.
async function loadAll() {
  try {
    [resources, requests] = await Promise.all([api("/api/resources"), api("/api/requests")]);
    await renderDashboard();
    renderResources();
    renderRequests();
    $("#nav-pending").textContent = requests.filter(r => r.status === "Pending").length;
  } catch (error) { notify(error.message); }
}
// Fill the dashboard statistics, inventory preview, and recent-request list.
async function renderDashboard() {
  const stats = await api("/api/stats");
  $("#stat-types").textContent = stats.resourceTypes;
  $("#stat-units").textContent = stats.totalUnits;
  $("#stat-available").textContent = stats.availableUnits;
  $("#stat-pending").textContent = stats.pending;
  const preview = resources.slice(0, 5);
  $("#resource-preview").innerHTML = preview.length ? preview.map(r => {
    const percent = r.quantity ? Math.round(r.available / r.quantity * 100) : 0;
    return `<div class="preview-row"><div class="preview-main"><div class="resource-icon">${categoryIcon(r.category)}</div><div><strong>${escapeHTML(r.name)}</strong><small>${escapeHTML(r.location)} · ${escapeHTML(r.category)}</small></div></div><div><div class="availability-bar"><span style="width:${percent}%"></span></div><div class="availability-label">${r.available} of ${r.quantity} available</div></div></div>`;
  }).join("") : `<div class="empty-state">Add a resource to get started.</div>`;
  const recent = requests.slice(0, 4);
  $("#recent-requests").innerHTML = recent.length ? recent.map(r => `<div class="recent-item"><div class="request-avatar">${escapeHTML(r.requester.split(/\s+/).map(x=>x[0]).slice(0,2).join("").toUpperCase())}</div><div class="recent-copy"><strong>${escapeHTML(r.requester)}</strong><small>${escapeHTML(r.resource_name)} · ${escapeHTML(r.start_date)}</small></div><span class="status ${r.status}">${r.status}</span></div>`).join("") : `<div class="empty-state">No requests have been submitted yet.</div>`;
}
// Apply the search/category filters and rebuild the inventory table.
function renderResources() {
  const search = ($("#resource-search")?.value || "").toLowerCase();
  const category = $("#category-filter")?.value || "All";
  const filtered = resources.filter(r => (category === "All" || r.category === category) &&
    [r.name,r.category,r.location,r.description].some(v => String(v).toLowerCase().includes(search)));
  $("#resource-count").textContent = `${filtered.length} item${filtered.length === 1 ? "" : "s"}`;
  $("#resource-empty").classList.toggle("hidden", filtered.length !== 0);
  $("#resource-table").innerHTML = filtered.map(r => `<tr>
    <td><div class="table-resource"><div class="resource-icon">${categoryIcon(r.category)}</div><div><strong>${escapeHTML(r.name)}</strong><small>${escapeHTML(r.description || "Shared school resource")}</small></div></div></td>
    <td>${escapeHTML(r.category)}</td><td>${escapeHTML(r.location)}</td>
    <td><div class="stock"><span class="stock-dot ${r.available <= 2 ? "low" : ""}"></span><strong>${r.available} / ${r.quantity}</strong></div></td>
    <td>${escapeHTML(r.condition)}</td>
    <td><div class="row-actions"><button class="small-action" data-edit-resource="${r.id}">Edit</button><button class="small-action danger" data-delete-resource="${r.id}">Delete</button></div></td>
  </tr>`).join("");
}
// Count requests by status and build the request-management table.
function renderRequests() {
  const counts = ["Pending","Approved","Rejected"].map(status => requests.filter(r => r.status === status).length);
  $("#request-pending").textContent = counts[0];
  $("#request-approved").textContent = counts[1];
  $("#request-rejected").textContent = counts[2];
  $("#request-empty").classList.toggle("hidden", requests.length !== 0);
  $("#request-table").innerHTML = requests.map(r => `<tr>
    <td><div class="table-resource"><div class="request-avatar">${escapeHTML(r.requester.split(/\s+/).map(x=>x[0]).slice(0,2).join("").toUpperCase())}</div><div><strong>${escapeHTML(r.requester)}</strong><small>${escapeHTML(r.department)}</small></div></div></td>
    <td>${escapeHTML(r.resource_name)}</td><td>${escapeHTML(r.start_date)} – ${escapeHTML(r.end_date)}</td><td>${r.quantity}</td><td><span class="status ${r.status}">${r.status}</span></td>
    <td><div class="row-actions">${r.status === "Pending" ? `<button class="small-action" data-status="${r.id}" data-value="Approved">Approve</button><button class="small-action danger" data-status="${r.id}" data-value="Rejected">Reject</button>` : `<button class="small-action" data-status="${r.id}" data-value="Pending">Reopen</button>`}<button class="small-action danger" data-delete-request="${r.id}">Delete</button></div></td>
  </tr>`).join("");
}
// Open the add/edit resource dialog. If a resource is supplied, pre-fill its fields.
function openResourceModal(resource) {
  $("#resource-form").reset();
  $("#resource-error").textContent = "";
  $("#resource-id").value = resource?.id || "";
  $("#resource-modal-title").textContent = resource ? "Edit resource" : "Add a resource";
  $("#resource-name").value = resource?.name || "";
  $("#resource-category").value = resource?.category || "Technology";
  $("#resource-location").value = resource?.location || "";
  $("#resource-quantity").value = resource?.quantity ?? 1;
  $("#resource-available").value = resource?.available ?? 1;
  $("#resource-condition").value = resource?.condition || "Good";
  $("#resource-description").value = resource?.description || "";
  $("#resource-modal").showModal();
}
// Prepare the reservation dialog and show only resources with stock available.
function openRequestModal() {
  $("#request-form").reset();
  $("#request-error").textContent = "";
  $("#request-resource").innerHTML = resources.filter(r => r.available > 0).map(r => `<option value="${r.id}">${escapeHTML(r.name)} (${r.available} available)</option>`).join("");
  if (!resources.some(r => r.available > 0)) return notify("No resources are currently available to request.");
  const today = new Date().toISOString().slice(0,10);
  $("#start-date").min = today; $("#end-date").min = today;
  $("#start-date").value = today; $("#end-date").value = today;
  $("#request-modal").showModal();
}

// Handle clicks on page controls. Event delegation also works for buttons
// that are created later when a table is re-rendered.
document.addEventListener("click", async event => {
  const pageButton = event.target.closest("[data-page]");
  if (pageButton) showPage(pageButton.dataset.page);
  if (event.target.closest('[data-action="new-request"]')) openRequestModal();
  const close = event.target.closest("[data-close]");
  if (close) $(`#${close.dataset.close}`).close();
  const edit = event.target.closest("[data-edit-resource]");
  if (edit) openResourceModal(resources.find(r => r.id === Number(edit.dataset.editResource)));
  const del = event.target.closest("[data-delete-resource]");
  if (del) {
    const resource = resources.find(r => r.id === Number(del.dataset.deleteResource));
    if (!confirm(`Delete "${resource.name}"? This cannot be undone.`)) return;
    try { await api(`/api/resources/${resource.id}`, { method:"DELETE" }); notify("Resource deleted."); await loadAll(); }
    catch (error) { notify(error.message); }
  }
  const deleteRequestButton = event.target.closest("[data-delete-request]");
  if (deleteRequestButton) {
    const request = requests.find(r => r.id === Number(deleteRequestButton.dataset.deleteRequest));
    if (!request) return;
    if (!confirm(`Delete the reservation request from ${request.requester} for ${request.resource_name}? This cannot be undone.`)) return;
    try {
      await api(`/api/requests/${request.id}`, { method:"DELETE" });
      notify("Request deleted.");
      await loadAll();
    } catch (error) { notify(error.message); }
  }
  const statusButton = event.target.closest("[data-status]");
  if (statusButton) {
    try {
      await api(`/api/requests/${statusButton.dataset.status}/status`, { method:"PATCH", body:JSON.stringify({status:statusButton.dataset.value}) });
      notify(`Request ${statusButton.dataset.value.toLowerCase()}.`); await loadAll();
    } catch (error) { notify(error.message); }
  }
});
$("#add-resource-btn").addEventListener("click", () => openResourceModal());
$("#resource-search").addEventListener("input", renderResources);
$("#category-filter").addEventListener("change", renderResources);
$("#refresh-btn").addEventListener("click", loadAll);
$("#mobile-menu").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
$("#start-date").addEventListener("change", () => { $("#end-date").min = $("#start-date").value; if ($("#end-date").value < $("#start-date").value) $("#end-date").value = $("#start-date").value; });

// When the resource form is submitted, send either a create or update request.
$("#resource-form").addEventListener("submit", async event => {
  event.preventDefault();
  const id = $("#resource-id").value;
  const payload = {
    name:$("#resource-name").value, category:$("#resource-category").value,
    location:$("#resource-location").value, quantity:Number($("#resource-quantity").value),
    available:Number($("#resource-available").value), condition:$("#resource-condition").value,
    description:$("#resource-description").value
  };
  if (payload.available > payload.quantity) return $("#resource-error").textContent = "Available units cannot exceed total units.";
  try {
    await api(id ? `/api/resources/${id}` : "/api/resources", { method:id ? "PATCH" : "POST", body:JSON.stringify(payload) });
    $("#resource-modal").close(); notify(id ? "Resource updated." : "Resource added."); await loadAll();
  } catch (error) { $("#resource-error").textContent = error.message; }
});
// When a reservation form is submitted, send its details to the server.
$("#request-form").addEventListener("submit", async event => {
  event.preventDefault();
  const payload = {
    resource_id:Number($("#request-resource").value), requester:$("#requester").value,
    department:$("#department").value, start_date:$("#start-date").value, end_date:$("#end-date").value,
    quantity:Number($("#request-quantity").value), purpose:$("#request-purpose").value
  };
  try {
    await api("/api/requests", { method:"POST", body:JSON.stringify(payload) });
    $("#request-modal").close(); notify("Your request was submitted for review."); await loadAll();
  } catch (error) { $("#request-error").textContent = error.message; }
});
$$(".nav-item").forEach(button => button.addEventListener("click", () => showPage(button.dataset.page)));

loadAll();
