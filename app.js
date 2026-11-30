// --- IndexedDB Setup ---
const DB_NAME = 'TailorMasterDB';
const DB_VERSION = 1;
const STORE_NAME = 'customers';
let db;

function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        
        request.onupgradeneeded = (event) => {
            db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            }
        };

        request.onsuccess = (event) => {
            db = event.target.result;
            resolve();
        };

        request.onerror = (event) => {
            console.error('IndexedDB error:', event.target.error);
            reject(event.target.error);
        };
    });
}

// --- DB Operations ---
function saveToDB(customer) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.put(customer);
        request.onsuccess = () => resolve();
        request.onerror = (e) => reject(e);
    });
}

function getAllFromDB() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = (e) => reject(e);
    });
}

function deleteFromDB(id) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = (e) => reject(e);
    });
}

function clearDB() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.clear();
        request.onsuccess = () => resolve();
        request.onerror = (e) => reject(e);
    });
}

// --- App State ---
let customers = [];
let currentFilter = 'All';
let currentCustomerForDetails = null;

// --- Initialize App ---
document.addEventListener('DOMContentLoaded', async () => {
    try {
        await initDB();
        await loadCustomers();
    } catch (e) {
        showToast('Database initialization failed!');
    }
});


// --- Customer Logic ---
async function loadCustomers() {
    customers = await getAllFromDB();
    // Sort by recent
    customers.sort((a, b) => b.updatedAt - a.updatedAt);
    renderCustomers();
}

function renderCustomers() {
    const list = document.getElementById('customer-list');
    const query = document.getElementById('search-input').value.toLowerCase();
    
    list.innerHTML = '';
    
    const filtered = customers.filter(c => {
        const matchesSearch = c.name.toLowerCase().includes(query) || c.phone.includes(query);
        const matchesStatus = currentFilter === 'All' || c.status === currentFilter;
        return matchesSearch && matchesStatus;
    });

    if (filtered.length === 0) {
        list.innerHTML = `<p style="text-align:center; color:var(--text-muted); margin-top:2rem;">No customers found</p>`;
        return;
    }

    filtered.forEach(c => {
        const card = document.createElement('div');
        card.className = 'customer-card';
        card.onclick = () => showCustomerDetails(c);
        
        let imgHtml = '';
        if (c.photo) {
            imgHtml = `<img src="${c.photo}" alt="${c.name}">`;
        } else {
            imgHtml = c.name.charAt(0).toUpperCase();
        }

        card.innerHTML = `
            <div class="card-img-placeholder">${imgHtml}</div>
            <div class="card-info">
                <h3>${c.name}</h3>
                <p><i class="ri-phone-line"></i> ${c.phone}</p>
                <span class="status-badge status-${c.status}">${c.status}</span>
            </div>
        `;
        list.appendChild(card);
    });
}

function filterByStatus(status) {
    currentFilter = status;
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.innerText === status) btn.classList.add('active');
    });
    renderCustomers();
}

function searchCustomers() {
    renderCustomers();
}

// --- Modal Controls ---
function openCustomerForm() {
    document.getElementById('customer-form').reset();
    document.getElementById('customer-id').value = '';
    document.getElementById('modal-title').innerText = 'New Customer';
    removePhoto();
    document.getElementById('customer-modal').classList.add('active');
}

function openSettings() {
    document.getElementById('settings-modal').classList.add('active');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
}

// --- Photo Handling ---
function previewImage(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            document.getElementById('photo-preview').src = e.target.result;
            document.getElementById('photo-base64').value = e.target.result;
            document.getElementById('photo-preview-container').style.display = 'block';
        }
        reader.readAsDataURL(file);
    }
}

function removePhoto() {
    document.getElementById('cust-photo').value = '';
    document.getElementById('photo-preview').src = '';
    document.getElementById('photo-base64').value = '';
    document.getElementById('photo-preview-container').style.display = 'none';
}

// --- Save / Edit Customer ---
async function saveCustomer(e) {
    e.preventDefault();
    
    const id = document.getElementById('customer-id').value;
    const isEdit = id !== '';
    
    const customerData = {
        id: isEdit ? id : 'CUST_' + Date.now(),
        name: document.getElementById('cust-name').value,
        phone: document.getElementById('cust-phone').value,
        status: document.getElementById('cust-status').value,
        date: document.getElementById('cust-date').value,
        measurements: {
            height: document.getElementById('m-height').value,
            shoulder: document.getElementById('m-shoulder').value,
            chest: document.getElementById('m-chest').value,
            waist: document.getElementById('m-waist').value,
            sleeve: document.getElementById('m-sleeve').value,
            salwarLength: document.getElementById('m-salwar-length').value,
            mohri: document.getElementById('m-mohri').value,
            belt: document.getElementById('m-belt').value,
        },
        photo: document.getElementById('photo-base64').value,
        updatedAt: Date.now()
    };

    if (isEdit) {
        // Handle history
        const existing = customers.find(c => c.id === id);
        if (existing) {
            customerData.history = existing.history || [];
            // If measurements changed, save old ones to history
            const oldM = JSON.stringify(existing.measurements);
            const newM = JSON.stringify(customerData.measurements);
            if (oldM !== newM) {
                customerData.history.push({
                    date: new Date().toLocaleDateString(),
                    measurements: existing.measurements
                });
            }
        }
    } else {
        customerData.history = [];
    }

    try {
        await saveToDB(customerData);
        await loadCustomers();
        closeModal('customer-modal');
        showToast(isEdit ? 'Customer updated!' : 'Customer saved!');
    } catch (err) {
        alert('Failed to save to database.');
    }
}

// --- Show Details ---
function showCustomerDetails(customer) {
    currentCustomerForDetails = customer;
    
    let photoHtml = '';
    if (customer.photo) {
        photoHtml = `<img src="${customer.photo}" style="width:100%; border-radius:12px; margin-bottom:15px; max-height:300px; object-fit:cover;">`;
    }

    let historyHtml = '';
    if (customer.history && customer.history.length > 0) {
        historyHtml = `<h3 class="section-title">Measurement History</h3>`;
        customer.history.forEach(h => {
            historyHtml += `
                <div class="history-box">
                    <strong>Date: ${h.date}</strong><br>
                    Chest: ${h.measurements.chest || '-'} | Waist: ${h.measurements.waist || '-'} | Salwar: ${h.measurements.salwarLength || '-'}
                </div>
            `;
        });
    }

    const html = `
        ${photoHtml}
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
            <h3 style="font-size:1.5rem; color:var(--text-main);">${customer.name}</h3>
            <span class="status-badge status-${customer.status}">${customer.status}</span>
        </div>
        <p style="color:var(--text-muted); margin-bottom:20px;"><i class="ri-phone-line"></i> ${customer.phone}</p>
        
        <h3 class="section-title">General Measurements</h3>
        <div class="detail-row"><span class="detail-label">Height</span><span class="detail-value">${customer.measurements.height || '-'}</span></div>
        <div class="detail-row"><span class="detail-label">Shoulder</span><span class="detail-value">${customer.measurements.shoulder || '-'}</span></div>
        <div class="detail-row"><span class="detail-label">Chest</span><span class="detail-value">${customer.measurements.chest || '-'}</span></div>
        <div class="detail-row"><span class="detail-label">Waist</span><span class="detail-value">${customer.measurements.waist || '-'}</span></div>
        <div class="detail-row"><span class="detail-label">Sleeve</span><span class="detail-value">${customer.measurements.sleeve || '-'}</span></div>
        
        <h3 class="section-title">Bottom Measurements</h3>
        <div class="detail-row"><span class="detail-label">Salwar Length</span><span class="detail-value">${customer.measurements.salwarLength || '-'}</span></div>
        <div class="detail-row"><span class="detail-label">Mohri</span><span class="detail-value">${customer.measurements.mohri || '-'}</span></div>
        <div class="detail-row"><span class="detail-label">Belt/Asan</span><span class="detail-value">${customer.measurements.belt || '-'}</span></div>
        
        ${historyHtml}
    `;
    
    document.getElementById('details-body').innerHTML = html;
    document.getElementById('details-modal').classList.add('active');
}

function editCurrentCustomer() {
    if (!currentCustomerForDetails) return;
    const c = currentCustomerForDetails;
    
    closeModal('details-modal');
    openCustomerForm();
    
    document.getElementById('modal-title').innerText = 'Edit Customer';
    document.getElementById('customer-id').value = c.id;
    document.getElementById('cust-name').value = c.name;
    document.getElementById('cust-phone').value = c.phone;
    document.getElementById('cust-status').value = c.status;
    document.getElementById('cust-date').value = c.date || '';
    
    document.getElementById('m-height').value = c.measurements.height;
    document.getElementById('m-shoulder').value = c.measurements.shoulder;
    document.getElementById('m-chest').value = c.measurements.chest;
    document.getElementById('m-waist').value = c.measurements.waist;
    document.getElementById('m-sleeve').value = c.measurements.sleeve;
    document.getElementById('m-salwar-length').value = c.measurements.salwarLength;
    document.getElementById('m-mohri').value = c.measurements.mohri;
    document.getElementById('m-belt').value = c.measurements.belt;
    
    if (c.photo) {
        document.getElementById('photo-preview').src = c.photo;
        document.getElementById('photo-base64').value = c.photo;
        document.getElementById('photo-preview-container').style.display = 'block';
    }
}

async function deleteCurrentCustomer() {
    if (!currentCustomerForDetails) return;
    
    if (confirm(`Are you sure you want to delete ${currentCustomerForDetails.name}?`)) {
        await deleteFromDB(currentCustomerForDetails.id);
        await loadCustomers();
        closeModal('details-modal');
        showToast('Customer deleted!');
    }
}

// --- Import / Export Backup ---
async function exportData() {
    try {
        const allData = await getAllFromDB();
        const dataStr = JSON.stringify(allData);
        const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
        
        const exportFileDefaultName = `TailorMaster_Backup_${new Date().toISOString().slice(0,10)}.json`;
        
        const linkElement = document.createElement('a');
        linkElement.setAttribute('href', dataUri);
        linkElement.setAttribute('download', exportFileDefaultName);
        linkElement.click();
        
        showToast('Backup Exported!');
    } catch (e) {
        alert('Export failed');
    }
}

function importData(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const importedData = JSON.parse(e.target.result);
            if (!Array.isArray(importedData)) {
                throw new Error("Invalid backup format");
            }
            
            if (confirm(`This will merge ${importedData.length} records. Continue?`)) {
                for (let c of importedData) {
                    await saveToDB(c);
                }
                await loadCustomers();
                showToast('Restore successful!');
                closeModal('settings-modal');
            }
        } catch (err) {
            alert('Failed to import backup. Invalid file.');
        }
    };
    reader.readAsText(file);
    event.target.value = ''; // Reset input
}

// --- Utils ---
function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.innerText = msg;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}
