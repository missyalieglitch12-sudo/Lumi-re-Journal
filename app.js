// App Logic for Lumière Journal

let db;
let currentUser = localStorage.getItem('lumiere_currentUser') || 'local';
let currentView = 'home';
let notes = [];
let lists = [];
let recordings = []; // metadata + blobs loaded from IndexedDB
let categories = [];
let settings = { darkMode: false, defaultFont: "'Poppins', sans-serif" };
let activeNoteId = null;
let activeListId = null;
let currentSearchQuery = '';

const loadDataForUser = () => {
    notes = JSON.parse(localStorage.getItem(`lumiere_notes_${currentUser}`)) || [];
    lists = JSON.parse(localStorage.getItem(`lumiere_lists_${currentUser}`)) || [];
    categories = JSON.parse(localStorage.getItem(`lumiere_categories_${currentUser}`)) || [];
    settings = JSON.parse(localStorage.getItem(`lumiere_settings_${currentUser}`)) || { darkMode: false, defaultFont: "'Poppins', sans-serif" };
};

const saveNotes = () => localStorage.setItem(`lumiere_notes_${currentUser}`, JSON.stringify(notes));
const saveLists = () => localStorage.setItem(`lumiere_lists_${currentUser}`, JSON.stringify(lists));
const saveCategories = () => localStorage.setItem(`lumiere_categories_${currentUser}`, JSON.stringify(categories));
const saveSettings = () => {
    localStorage.setItem(`lumiere_settings_${currentUser}`, JSON.stringify(settings));
    applySettings();
};

const applySettings = () => {
    document.body.className = '';
    const theme = settings.theme || (settings.darkMode ? 'dark' : 'default');
    if (theme === 'dark') document.body.classList.add('dark-mode');
    else if (theme !== 'default') document.body.classList.add(`theme-${theme}`);
    
    if (theme === 'custom' && settings.customColors) {
        document.documentElement.style.setProperty('--custom-bg-primary', settings.customColors.bgPrimary);
        document.documentElement.style.setProperty('--custom-card-bg', settings.customColors.cardBg);
        document.documentElement.style.setProperty('--custom-text-primary', settings.customColors.textPrimary);
        document.documentElement.style.setProperty('--custom-accent-color', settings.customColors.accent);
    }
    
    document.documentElement.style.setProperty('--font-body', settings.defaultFont);
};

const getFormattedDate = () => {
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    return new Date().toLocaleDateString('en-US', options);
};

const fileToBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = error => reject(error);
});

// Initialize IndexedDB for Recordings
const initDB = () => {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('LumiereDB', 2);
        request.onupgradeneeded = (e) => {
            db = e.target.result;
            if (!db.objectStoreNames.contains('recordings')) {
                db.createObjectStore('recordings', { keyPath: 'id' });
            }
        };
        request.onsuccess = (e) => {
            db = e.target.result;
            const transaction = db.transaction(['recordings'], 'readonly');
            const store = transaction.objectStore('recordings');
            const getAll = store.getAll();
            getAll.onsuccess = () => {
                const allRecs = getAll.result || [];
                recordings = currentUser ? allRecs.filter(r => r.user === currentUser) : [];
                resolve();
            };
        };
        request.onerror = (e) => reject(e.target.error);
    });
};

const saveRecordingToDB = (recording) => {
    recording.user = currentUser;
    const transaction = db.transaction(['recordings'], 'readwrite');
    const store = transaction.objectStore('recordings');
    store.put(recording);
    recordings.unshift(recording);
};

const deleteRecordingFromDB = (id) => {
    const transaction = db.transaction(['recordings'], 'readwrite');
    const store = transaction.objectStore('recordings');
    store.delete(id);
    recordings = recordings.filter(r => r.id !== id);
};

document.addEventListener('DOMContentLoaded', async () => {
    feather.replace();

    const navLinks = document.querySelectorAll('.sidebar .nav-links li');
    const mainContent = document.getElementById('main-content');
    const btnMobileMenu = document.getElementById('btn-mobile-menu');
    const sidebar = document.querySelector('.sidebar');
    const btnSignOut = document.getElementById('btn-sign-out');

    if (btnMobileMenu && sidebar) {
        btnMobileMenu.addEventListener('click', () => {
            sidebar.classList.toggle('open');
        });
        navLinks.forEach(link => {
            link.addEventListener('click', () => {
                if (window.innerWidth <= 768) sidebar.classList.remove('open');
            });
        });
    }

    const searchInput = document.getElementById('global-search-input');
    if (searchInput) {
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const query = e.target.value.toLowerCase().trim();
                if (query !== '') {
                    currentSearchQuery = query;
                    currentView = 'search';
                    renderView('search');
                    navLinks.forEach(l => l.classList.remove('active'));
                }
            }
        });
    }

    const renderView = (viewName) => {
        // Toggle mobile menu visibility
        if (btnMobileMenu) {
            btnMobileMenu.style.display = viewName === 'auth' ? 'none' : '';
        }

        const template = document.getElementById(`view-${viewName}`);
        mainContent.style.opacity = 0; 
        setTimeout(() => {
            mainContent.innerHTML = ''; 
            if (template) {
                const clone = template.content.cloneNode(true);
                mainContent.appendChild(clone);
                feather.replace();

                if (viewName === 'auth') initAuthView();
                else if (viewName === 'home') initHomeView();
                else if (viewName === 'notes') initNotesView();
                else if (viewName === 'note-editor') initNoteEditorView();
                else if (viewName === 'lists') initListsView();
                else if (viewName === 'list-editor') initListEditorView();
                else if (viewName === 'categories') initCategoriesView();
                else if (viewName === 'calendar') initCalendarView();
                else if (viewName === 'recordings') initRecordingsView();
                else if (viewName === 'search') initSearchView();
                else if (viewName === 'settings') initSettingsView();
            }
            mainContent.style.opacity = 1;
        }, 200);
    };

    const initAuthView = () => {
        const signinSection = document.getElementById('auth-signin-section');
        const signupSection = document.getElementById('auth-signup-section');
        const forgotSection = document.getElementById('auth-forgot-section');
        
        const btnGoSignup = document.getElementById('btn-auth-go-signup');
        const btnGoSignin = document.getElementById('btn-auth-go-signin');
        const btnGoForgot = document.getElementById('btn-auth-forgot-passcode');
        const btnForgotBack = document.getElementById('btn-auth-forgot-back');
        
        const btnSignin = document.getElementById('btn-auth-signin');
        const btnSignup = document.getElementById('btn-auth-signup');
        const btnGetQuestion = document.getElementById('btn-auth-get-question');
        
        const inputSigninName = document.getElementById('auth-signin-name');
        const inputSigninCode = document.getElementById('auth-signin-code');
        const inputSignupName = document.getElementById('auth-signup-name');
        const inputSignupCode = document.getElementById('auth-signup-code');
        const inputSignupQuestion = document.getElementById('auth-signup-question');
        
        const inputForgotName = document.getElementById('auth-forgot-name');
        const questionDisplay = document.getElementById('auth-question-display');
        const questionText = document.getElementById('auth-security-question-text');

        // Toggle Password Visibility
        document.querySelectorAll('.btn-toggle-password').forEach(btn => {
            btn.onclick = () => {
                const targetId = btn.getAttribute('data-target');
                const input = document.getElementById(targetId);
                if (input.type === 'password') {
                    input.type = 'text';
                    btn.innerHTML = '<i data-feather="eye-off"></i>';
                } else {
                    input.type = 'password';
                    btn.innerHTML = '<i data-feather="eye"></i>';
                }
                feather.replace();
            };
        });

        const getAccounts = () => JSON.parse(localStorage.getItem('lumiere_accounts')) || {};
        const saveAccounts = (accounts) => localStorage.setItem('lumiere_accounts', JSON.stringify(accounts));

        const loginUser = async (username) => {
            currentUser = username;
            localStorage.setItem('lumiere_currentUser', username);
            loadDataForUser();
            applySettings();
            await initDB();
            
            navLinks.forEach(l => l.classList.remove('active'));
            document.querySelector('.sidebar .nav-links li[data-view="settings"]').classList.add('active');
            renderView('settings');
        };

        if (btnGoSignup) {
            btnGoSignup.onclick = () => {
                signinSection.style.display = 'none';
                signupSection.style.display = 'block';
                forgotSection.style.display = 'none';
            };
        }

        if (btnGoSignin) {
            btnGoSignin.onclick = () => {
                signupSection.style.display = 'none';
                signinSection.style.display = 'block';
                forgotSection.style.display = 'none';
            };
        }

        if (btnGoForgot) {
            btnGoForgot.onclick = () => {
                signinSection.style.display = 'none';
                forgotSection.style.display = 'block';
                signupSection.style.display = 'none';
                questionDisplay.style.display = 'none';
                inputForgotName.value = '';
            };
        }

        if (btnForgotBack) {
            btnForgotBack.onclick = () => {
                forgotSection.style.display = 'none';
                signinSection.style.display = 'block';
            };
        }

        if (btnGetQuestion) {
            btnGetQuestion.onclick = () => {
                const name = inputForgotName.value.trim().toLowerCase();
                if (!name) {
                    alert('Please enter your Account Name.');
                    return;
                }
                const accounts = getAccounts();
                const accountData = accounts[name];
                if (!accountData) {
                    alert('Account not found.');
                    return;
                }
                
                const storedQuestion = typeof accountData === 'string' ? 'No security question was set for this older account.' : (accountData.securityQuestion || 'No security question provided.');
                questionText.textContent = storedQuestion;
                questionDisplay.style.display = 'block';
            };
        }

        if (btnSignin) {
            btnSignin.onclick = async () => {
                const name = inputSigninName.value.trim().toLowerCase();
                const code = inputSigninCode.value.trim();
                if (!name || !code) {
                    alert('Please enter both your Account Name and Passcode.');
                    return;
                }
                const accounts = getAccounts();
                const accountData = accounts[name];
                
                if (accountData) {
                    const storedPasscode = typeof accountData === 'string' ? accountData : accountData.passcode;
                    if (storedPasscode === code) {
                        await loginUser(name);
                        return;
                    }
                }
                alert('Invalid Account Name or Passcode.');
            };
        }

        if (btnSignup) {
            btnSignup.onclick = async () => {
                const name = inputSignupName.value.trim().toLowerCase();
                const code = inputSignupCode.value.trim();
                const question = inputSignupQuestion.value.trim();
                
                if (!name || !code || !question) {
                    alert('Please enter an Account Name, a Custom Passcode, and a Security Question.');
                    return;
                }
                const accounts = getAccounts();
                if (accounts[name]) {
                    alert('An account with this name already exists.');
                    return;
                }
                accounts[name] = { passcode: code, securityQuestion: question };
                saveAccounts(accounts);
                await loginUser(name);
            };
        }
    };

    const initHomeView = () => {
        const dateDisplay = document.getElementById('today-date');
        if (dateDisplay) dateDisplay.textContent = getFormattedDate();

        const btnQuickAdd = document.getElementById('btn-quick-add');
        if (btnQuickAdd) {
            btnQuickAdd.addEventListener('click', () => {
                activeNoteId = null;
                renderView('note-editor');
            });
        }

        const searchInput = document.getElementById('global-search-input');
        if (searchInput) {
            searchInput.value = '';
            searchInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && searchInput.value.trim() !== '') {
                    currentSearchQuery = searchInput.value.trim();
                    currentView = 'search';
                    renderView('search');
                }
            });
        }

        const calendarPreview = document.querySelector('.calendar-preview');
        if (calendarPreview) {
            let currentDate = new Date();
            const year = currentDate.getFullYear();
            const month = currentDate.getMonth();
            const firstDay = new Date(year, month, 1).getDay();
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            const todayStr = currentDate.toDateString();

            const getCatColor = (catId) => {
                const cat = categories.find(c => c.id === catId);
                return cat ? cat.color : 'var(--clr-beige)';
            };

            let gridHTML = `<div style="display:grid; grid-template-columns:repeat(7, 1fr); gap:4px; text-align:center; font-size:0.8rem; margin-top:1rem;">
                <div style="font-weight:bold; color:#888;">S</div><div style="font-weight:bold; color:#888;">M</div><div style="font-weight:bold; color:#888;">T</div><div style="font-weight:bold; color:#888;">W</div><div style="font-weight:bold; color:#888;">T</div><div style="font-weight:bold; color:#888;">F</div><div style="font-weight:bold; color:#888;">S</div>`;
            
            for (let i = 0; i < firstDay; i++) {
                gridHTML += `<div></div>`;
            }

            for (let i = 1; i <= daysInMonth; i++) {
                const dateStr = new Date(year, month, i).toDateString();
                const isToday = dateStr === todayStr;
                const notesDay = notes.filter(n => new Date(n.updatedAt).toDateString() === dateStr);
                const listsDay = lists.filter(l => new Date(l.updatedAt).toDateString() === dateStr);
                const recsDay = recordings.filter(r => new Date(r.createdAt).toDateString() === dateStr);
                
                let dotHTML = '';
                if(notesDay.length) notesDay.forEach(n => dotHTML += `<span style="display:inline-block; width:4px; height:4px; border-radius:50%; background-color:${getCatColor(n.categoryId)}; margin:1px;"></span>`);
                if(listsDay.length) listsDay.forEach(l => dotHTML += `<span style="display:inline-block; width:4px; height:4px; border-radius:50%; background-color:${getCatColor(l.categoryId)}; margin:1px;"></span>`);
                if(recsDay.length) recsDay.forEach(r => dotHTML += `<span style="display:inline-block; width:4px; height:4px; border-radius:50%; background-color:#888; margin:1px;"></span>`);

                gridHTML += `
                    <div style="padding:4px; border-radius:4px; cursor:pointer; border: 1px solid ${isToday ? 'var(--clr-rose-gold)' : 'transparent'}; background:${isToday ? 'var(--clr-beige)' : 'rgba(233, 222, 207, 0.2)'};" 
                         onclick="currentSearchQuery='date:${dateStr}'; currentView='search'; renderView('search');">
                        ${i}
                        <div style="display:flex; flex-wrap:wrap; justify-content:center; margin-top:2px; height:6px; overflow:hidden;">${dotHTML}</div>
                    </div>`;
            }
            gridHTML += `</div>`;
            calendarPreview.innerHTML = `<h3 style="border-bottom:1px solid var(--clr-beige); padding-bottom:0.5rem; margin-bottom:0.5rem;">${currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })} Preview</h3>` + gridHTML;
        }

        const recentNotesContainer = document.getElementById('home-recent-notes');
        if (recentNotesContainer) {
            if (notes.length > 0) {
                recentNotesContainer.innerHTML = notes.slice(0, 3).map(n => `
                    <div class="recent-note-item" data-id="${n.id}" style="padding: 10px; border-bottom: 1px solid var(--clr-beige); cursor: pointer;">
                        <strong>${n.title || 'Untitled'}</strong><br>
                        <small style="color: #888;">${new Date(n.updatedAt).toLocaleDateString()}</small>
                    </div>
                `).join('');
                document.querySelectorAll('.recent-note-item').forEach(el => el.addEventListener('click', () => {
                    activeNoteId = el.getAttribute('data-id');
                    renderView('note-editor');
                }));
            } else recentNotesContainer.innerHTML = 'No recent notes';
        }

        const recentListsContainer = document.getElementById('home-recent-lists');
        if (recentListsContainer) {
            if (lists.length > 0) {
                recentListsContainer.innerHTML = lists.slice(0, 3).map(l => `
                    <div class="recent-list-item" data-id="${l.id}" style="padding: 10px; border-bottom: 1px solid var(--clr-beige); cursor: pointer;">
                        <strong>${l.title || 'Untitled List'}</strong><br>
                        <small style="color: #888;">${l.items.filter(i=>i.completed).length}/${l.items.length} tasks</small>
                    </div>
                `).join('');
                document.querySelectorAll('.recent-list-item').forEach(el => el.addEventListener('click', () => {
                    activeListId = el.getAttribute('data-id');
                    renderView('list-editor');
                }));
            } else recentListsContainer.innerHTML = 'No recent lists';
        }

        const recentRecordingsContainer = document.getElementById('home-recent-recordings');
        if (recentRecordingsContainer) {
            if (recordings.length > 0) {
                recentRecordingsContainer.innerHTML = recordings.slice(0, 3).map(r => `
                    <div style="padding: 10px; border-bottom: 1px solid var(--clr-beige);">
                        <strong>${r.title || 'Voice Note'}</strong><br>
                        <small style="color: #888;">${new Date(r.createdAt).toLocaleDateString()}</small>
                    </div>
                `).join('');
            } else recentRecordingsContainer.innerHTML = 'No recent recordings';
        }
    };

    const initNotesView = () => {
        document.getElementById('btn-new-note').addEventListener('click', () => {
            activeNoteId = null;
            renderView('note-editor');
        });
        const notesGrid = document.getElementById('notes-grid');
        notes.forEach(note => {
            const card = document.createElement('div');
            card.className = `note-card bg-${note.background || 'none'}`;
            if(note.background === 'custom' && note.customBg) {
                card.style.backgroundImage = `url(${note.customBg})`;
                card.style.backgroundSize = 'cover';
            }
            if (note.style && note.style.bgColor) {
                card.style.backgroundColor = note.style.bgColor;
            }
            card.innerHTML = `
                <h4 style="font-family:${note.font || 'inherit'}; color:${note.titleColor || 'inherit'}">${note.title || 'Untitled'}</h4>
                <p style="font-family:${note.font || 'inherit'}; color:${note.textColor || 'inherit'}">${note.content.replace(/<[^>]+>/g, ' ').substring(0, 150)}</p>
            `;
            card.addEventListener('click', () => {
                activeNoteId = note.id;
                renderView('note-editor');
            });
            notesGrid.appendChild(card);
        });
    };

    const initNoteEditorView = () => {
        const titleInput = document.getElementById('note-title-input');
        const categorySelect = document.getElementById('note-category-select');
        const contentInput = document.getElementById('note-content-input');
        const bgSelector = document.getElementById('note-bg-selector');
        const bgColorOverride = document.getElementById('note-bg-color-override');
        const fontSelector = document.getElementById('note-font-selector');
        const fontSizeSelector = document.getElementById('note-font-size-selector');
        const titleColorPicker = document.getElementById('note-title-color-picker');
        const textColorPicker = document.getElementById('note-text-color-picker');
        const bgOpacity = document.getElementById('note-bg-opacity');
        const bgInput = document.getElementById('note-bg-input');
        const stickerPanel = document.getElementById('sticker-panel');
        const stickerUpload = document.getElementById('sticker-upload-input');
        const imageInput = document.getElementById('note-image-input');
        const editorContainer = document.querySelector('.editor-container');
        const imageToolbar = document.getElementById('image-manipulation-toolbar');

        let currentBg = 'default';
        let customBgData = null;
        let currentOpacity = 1;
        let currentStickers = [];

        let selectedImage = null;
        let selectedStickerObj = null;

        categorySelect.innerHTML = '<option value="">No Category</option>';
        categories.forEach(cat => categorySelect.innerHTML += `<option value="${cat.id}">${cat.name}</option>`);

        if (activeNoteId) {
            const existingNote = notes.find(n => n.id === activeNoteId);
            if (existingNote) {
                titleInput.value = existingNote.title;
                contentInput.innerHTML = existingNote.content;
                currentBg = existingNote.background || 'default';
                customBgData = existingNote.customBg || null;
                currentOpacity = existingNote.bgOpacity || 1;
                currentStickers = existingNote.stickers ? JSON.parse(JSON.stringify(existingNote.stickers)) : [];
                if (existingNote.categoryId) categorySelect.value = existingNote.categoryId;
                
                if (existingNote.titleColor) {
                    titleColorPicker.value = existingNote.titleColor;
                    titleInput.style.color = existingNote.titleColor;
                }
                if (existingNote.textColor) {
                    textColorPicker.value = existingNote.textColor;
                    contentInput.style.color = existingNote.textColor;
                }
                if (existingNote.fontSize) {
                    fontSizeSelector.value = existingNote.fontSize;
                    contentInput.style.fontSize = existingNote.fontSize;
                }
                
                if(existingNote.font) {
                    fontSelector.value = existingNote.font;
                    contentInput.style.fontFamily = existingNote.font;
                    titleInput.style.fontFamily = existingNote.font;
                }
                
                if (existingNote.style && existingNote.style.bgColor) {
                    bgColorOverride.value = existingNote.style.bgColor;
                }
            }
        }

        const applyBackground = () => {
            editorContainer.className = 'editor-container';
            if (currentBg !== 'custom') {
                editorContainer.classList.add(`bg-${currentBg}`);
                editorContainer.style.setProperty('--bg-image', 'none');
            } else if (customBgData) {
                editorContainer.style.setProperty('--bg-image', `url(${customBgData})`);
            }
            editorContainer.style.setProperty('--bg-opacity', currentOpacity);
            bgSelector.value = currentBg;
            bgOpacity.value = currentOpacity;
            editorContainer.style.backgroundColor = bgColorOverride.value;
        };
        applyBackground();

        bgColorOverride.addEventListener('input', applyBackground);

        bgSelector.addEventListener('change', (e) => {
            if (e.target.value === 'custom') bgInput.click();
            else { currentBg = e.target.value; applyBackground(); }
        });
        bgOpacity.addEventListener('input', (e) => {
            currentOpacity = e.target.value;
            applyBackground();
        });
        bgInput.addEventListener('change', async (e) => {
            if (e.target.files[0]) {
                customBgData = await fileToBase64(e.target.files[0]);
                currentBg = 'custom';
                applyBackground();
            }
        });

        fontSelector.addEventListener('change', (e) => {
            const f = e.target.value;
            contentInput.style.fontFamily = f === 'default' ? 'inherit' : f;
            titleInput.style.fontFamily = f === 'default' ? 'inherit' : f;
        });

        fontSizeSelector.addEventListener('change', (e) => {
            contentInput.style.fontSize = e.target.value;
        });

        titleColorPicker.addEventListener('input', (e) => {
            titleInput.style.color = e.target.value;
        });

        textColorPicker.addEventListener('input', (e) => {
            contentInput.style.color = e.target.value;
        });

        document.getElementById('btn-toggle-stickers').addEventListener('click', () => {
            stickerPanel.style.display = stickerPanel.style.display === 'none' ? 'flex' : 'none';
        });

        const setupStickerDrags = () => {
            stickerPanel.querySelectorAll('.sticker-emoji').forEach(s => {
                s.ondragstart = e => {
                    e.dataTransfer.setData('sticker-src', s.src || s.textContent);
                    e.dataTransfer.setData('sticker-type', s.src ? 'img' : 'text');
                };
            });
        };
        setupStickerDrags();

        document.getElementById('btn-upload-sticker').addEventListener('click', () => stickerUpload.click());
        stickerUpload.addEventListener('change', async (e) => {
            if (e.target.files[0]) {
                const b64 = await fileToBase64(e.target.files[0]);
                const img = document.createElement('img');
                img.src = b64;
                img.className = 'sticker-emoji custom-sticker';
                img.draggable = true;
                img.style.width = '60px';
                stickerPanel.insertBefore(img, document.getElementById('btn-upload-sticker'));
                setupStickerDrags();
            }
        });

        const renderStickers = () => {
            editorContainer.querySelectorAll('.absolute-sticker').forEach(el => el.remove());
            currentStickers.forEach(stk => {
                const el = document.createElement(stk.type === 'img' ? 'img' : 'div');
                el.id = stk.id;
                if(stk.type === 'img') el.src = stk.src;
                else el.textContent = stk.src;
                
                el.className = 'absolute-sticker';
                el.style.position = 'absolute';
                el.style.left = stk.x + 'px';
                el.style.top = stk.y + 'px';
                if(stk.type === 'img') el.style.width = stk.width + 'px';
                else {
                    el.style.fontSize = (stk.width/1.5) + 'px';
                    el.style.lineHeight = 1;
                }
                el.style.transform = `rotate(${stk.rotation}deg)`;
                el.style.cursor = 'pointer';
                el.style.zIndex = '50';
                el.style.userSelect = 'none';
        
                el.onclick = (e) => {
                    e.stopPropagation();
                    showImageToolbar(el, stk);
                };
                editorContainer.appendChild(el);
            });
        };

        // Capture phase listeners to prevent contenteditable from natively grabbing the drop
        const handleStickerDragOver = e => {
            if(e.dataTransfer.types.includes('sticker-src')) {
                e.preventDefault();
                e.stopPropagation();
            }
        };
        const handleStickerDrop = e => {
            if(e.dataTransfer.types.includes('sticker-src')) {
                e.preventDefault();
                e.stopPropagation();
                const src = e.dataTransfer.getData('sticker-src');
                const type = e.dataTransfer.getData('sticker-type');
                if(!src) return;
                const rect = editorContainer.getBoundingClientRect();
                currentStickers.push({
                    id: 'stk_' + Date.now(),
                    type, src, 
                    x: e.clientX - rect.left - 30, // offset for center
                    y: e.clientY - rect.top - 30,
                    width: 60, rotation: 0
                });
                renderStickers();
            }
        };
        
        editorContainer.addEventListener('dragover', handleStickerDragOver, true);
        editorContainer.addEventListener('drop', handleStickerDrop, true);
        
        renderStickers();

        document.getElementById('btn-insert-image').addEventListener('click', () => imageInput.click());
        imageInput.addEventListener('change', async (e) => {
            if (e.target.files[0]) {
                const b64 = await fileToBase64(e.target.files[0]);
                document.execCommand('insertImage', false, b64);
                setTimeout(() => attachImageListeners(), 100);
            }
        });

        const showImageToolbar = (el, stkObj = null) => {
            selectedImage = el;
            selectedStickerObj = stkObj;
            imageToolbar.style.display = 'flex';
            const rect = el.getBoundingClientRect();
            const edRect = editorContainer.getBoundingClientRect();
            imageToolbar.style.top = (rect.top - edRect.top - 45) + 'px';
            imageToolbar.style.left = (rect.left - edRect.left) + 'px';
        };

        const attachImageListeners = () => {
            contentInput.querySelectorAll('img').forEach(img => {
                img.onclick = (e) => {
                    e.stopPropagation();
                    showImageToolbar(img, null);
                };
            });
        };
        attachImageListeners();

        contentInput.addEventListener('click', () => {
            imageToolbar.style.display = 'none';
            selectedImage = null;
            selectedStickerObj = null;
        });

        document.getElementById('img-tool-bigger').onclick = (e) => {
            e.stopPropagation();
            if(selectedImage) {
                if(selectedStickerObj) {
                    selectedStickerObj.width += 15;
                    renderStickers();
                    showImageToolbar(document.getElementById(selectedStickerObj.id), selectedStickerObj);
                } else {
                    selectedImage.style.width = (selectedImage.clientWidth + 20) + 'px';
                    showImageToolbar(selectedImage, null);
                }
            }
        };
        document.getElementById('img-tool-smaller').onclick = (e) => {
            e.stopPropagation();
            if(selectedImage) {
                if(selectedStickerObj) {
                    selectedStickerObj.width = Math.max(15, selectedStickerObj.width - 15);
                    renderStickers();
                    showImageToolbar(document.getElementById(selectedStickerObj.id), selectedStickerObj);
                } else {
                    selectedImage.style.width = Math.max(20, selectedImage.clientWidth - 20) + 'px';
                    showImageToolbar(selectedImage, null);
                }
            }
        };
        document.getElementById('img-tool-rotate-left').onclick = (e) => {
            e.stopPropagation();
            if(selectedImage) {
                if(selectedStickerObj) {
                    selectedStickerObj.rotation -= 15;
                    renderStickers();
                } else {
                    let rot = parseInt(selectedImage.dataset.rotation || 0) - 15;
                    selectedImage.dataset.rotation = rot;
                    selectedImage.style.transform = `rotate(${rot}deg)`;
                }
            }
        };
        document.getElementById('img-tool-rotate-right').onclick = (e) => {
            e.stopPropagation();
            if(selectedImage) {
                if(selectedStickerObj) {
                    selectedStickerObj.rotation += 15;
                    renderStickers();
                } else {
                    let rot = parseInt(selectedImage.dataset.rotation || 0) + 15;
                    selectedImage.dataset.rotation = rot;
                    selectedImage.style.transform = `rotate(${rot}deg)`;
                }
            }
        };
        document.getElementById('img-tool-delete').onclick = (e) => {
            e.stopPropagation();
            if(selectedImage) {
                if(selectedStickerObj) {
                    currentStickers = currentStickers.filter(s => s.id !== selectedStickerObj.id);
                    renderStickers();
                } else {
                    selectedImage.remove();
                }
                imageToolbar.style.display = 'none';
            }
        };

        ['bold', 'italic', 'underline'].forEach(cmd => {
            document.querySelector(`.editor-toolbar button[title="${cmd.charAt(0).toUpperCase()+cmd.slice(1)}"]`)
                .addEventListener('click', () => {
                    document.execCommand(cmd, false, null);
                    contentInput.focus();
                });
        });

        document.getElementById('btn-back-notes').addEventListener('click', () => renderView('notes'));
        document.getElementById('btn-save-note').addEventListener('click', () => {
            const title = titleInput.value;
            const content = contentInput.innerHTML;
            const now = new Date().toISOString();
            const titleColor = titleColorPicker.value;
            const textColor = textColorPicker.value;
            const fontSize = fontSizeSelector.value;
            const categoryId = categorySelect.value;
            const style = { bgColor: bgColorOverride.value };
            
            if (activeNoteId) {
                const idx = notes.findIndex(n => n.id === activeNoteId);
                notes[idx] = { ...notes[idx], title, content, categoryId, style, stickers: currentStickers, background: currentBg, customBg: customBgData, bgOpacity: currentOpacity, font: fontSelector.value, titleColor, textColor, fontSize, updatedAt: now };
            } else {
                const newNote = { id: 'note_'+Date.now(), title, content, categoryId, style, stickers: currentStickers, background: currentBg, customBg: customBgData, bgOpacity: currentOpacity, font: fontSelector.value, titleColor, textColor, fontSize, createdAt: now, updatedAt: now };
                notes.unshift(newNote); 
                activeNoteId = newNote.id;
            }
            saveNotes();
            const btn = document.getElementById('btn-save-note');
            btn.innerHTML = `<i data-feather="check"></i> Saved`; feather.replace();
            setTimeout(() => { btn.innerHTML = `<i data-feather="save"></i> Save`; feather.replace(); }, 2000);
        });

        document.getElementById('btn-delete-note').addEventListener('click', () => {
            if(confirm("Delete this luxurious note?")) {
                if(activeNoteId) {
                    notes = notes.filter(n => n.id !== activeNoteId);
                    saveNotes();
                }
                renderView('notes');
            }
        });
    };

    const initListsView = () => {
        document.getElementById('btn-new-list').addEventListener('click', () => { activeListId = null; renderView('list-editor'); });
        const listsGrid = document.getElementById('lists-grid');
        listsGrid.innerHTML = '';
        lists.forEach(list => {
            const card = document.createElement('div');
            card.className = 'note-card'; 
            if (list.style) {
                if (list.style.bgColor) card.style.backgroundColor = list.style.bgColor;
                if (list.style.textColor) card.style.color = list.style.textColor;
                if (list.style.fontFamily) card.style.fontFamily = list.style.fontFamily;
            }
            const completedCount = list.items.filter(i => i.completed).length;
            const totalCount = list.items.length;
            const progress = totalCount === 0 ? 0 : (completedCount / totalCount) * 100;
            let previewHTML = list.items.map(item => `
                <div style="font-size:0.9rem; margin-bottom:4px; opacity:0.8; ${item.completed ? 'text-decoration:line-through; opacity:0.5;' : ''}">
                    <i data-feather="${item.completed ? 'check-square' : 'square'}" style="width:12px; height:12px;"></i> ${item.text}
                </div>`).join('');
            card.innerHTML = `<h4>${list.title || 'Untitled List'}</h4>
                <div style="margin-top:0.5rem; margin-bottom:1.5rem; max-height:80px; overflow-y:auto; padding-right:4px;">${previewHTML}</div>
                <div class="list-progress" style="margin-top:auto;"><div class="list-progress-bar" style="width: ${progress}%"></div></div>
                <small style="position:absolute; bottom:1.5rem; opacity:0.6;">${completedCount}/${totalCount} tasks</small>`;
            card.addEventListener('click', () => { activeListId = list.id; renderView('list-editor'); });
            listsGrid.appendChild(card);
        });
    };

    const initListEditorView = () => {
        const titleInput = document.getElementById('list-title-input');
        const itemsContainer = document.getElementById('list-items-container');
        const categorySelect = document.getElementById('list-category-select');
        const fontSelector = document.getElementById('list-font-selector');
        const textColorOverride = document.getElementById('list-text-color-override');
        const bgColorOverride = document.getElementById('list-bg-color-override');
        const container = document.getElementById('list-editor-container');

        categorySelect.innerHTML = '<option value="">No Category</option>';
        categories.forEach(cat => categorySelect.innerHTML += `<option value="${cat.id}">${cat.name}</option>`);

        let currentListItems = activeListId ? JSON.parse(JSON.stringify(lists.find(l => l.id === activeListId).items)) : [];
        if (activeListId) {
            const existingList = lists.find(l => l.id === activeListId);
            titleInput.value = existingList.title;
            if (existingList.categoryId) categorySelect.value = existingList.categoryId;
            if (existingList.style) {
                if (existingList.style.fontFamily) fontSelector.value = existingList.style.fontFamily;
                if (existingList.style.textColor) textColorOverride.value = existingList.style.textColor;
                if (existingList.style.bgColor) bgColorOverride.value = existingList.style.bgColor;
            }
        }

        const applyListStyles = () => {
            const font = fontSelector.value === 'default' ? 'inherit' : fontSelector.value;
            container.style.fontFamily = font;
            container.style.color = textColorOverride.value;
            container.style.backgroundColor = bgColorOverride.value;
            
            if (titleInput) {
                titleInput.style.fontFamily = font;
                titleInput.style.color = textColorOverride.value;
            }
            document.querySelectorAll('.list-item-text').forEach(el => {
                el.style.fontFamily = font;
                // Don't override color if it's completed (handled by css), but set base color otherwise
                if (!el.classList.contains('completed')) {
                    el.style.color = textColorOverride.value;
                }
            });
        };
        fontSelector.onchange = applyListStyles;
        textColorOverride.oninput = applyListStyles;
        bgColorOverride.oninput = applyListStyles;
        applyListStyles();

            const renderItems = () => {
                itemsContainer.innerHTML = '';
                currentListItems.forEach((item, index) => {
                    const row = document.createElement('div');
                    row.className = 'list-item-row';
                    row.setAttribute('draggable', 'true');
                    row.innerHTML = `
                        <div class="drag-handle"><i data-feather="grid"></i></div>
                        <input type="checkbox" class="list-item-checkbox" ${item.completed ? 'checked' : ''}>
                        <input type="text" class="list-item-text ${item.completed ? 'completed' : ''}" value="${item.text.replace(/"/g, '&quot;')}">
                        <button class="btn-delete-item"><i data-feather="x"></i></button>
                    `;
                    row.querySelector('.list-item-checkbox').onchange = e => {
                        item.completed = e.target.checked; renderItems();
                    };
                    row.querySelector('.list-item-text').oninput = e => item.text = e.target.value;
                    row.querySelector('.btn-delete-item').onclick = () => { currentListItems.splice(index, 1); renderItems(); };
                    
                    row.ondragstart = e => { e.dataTransfer.setData('text/plain', index); row.classList.add('dragging'); };
                    row.ondragend = () => row.classList.remove('dragging');
                    row.ondragover = e => e.preventDefault();
                    row.ondrop = e => {
                        e.preventDefault();
                        const fromIndex = parseInt(e.dataTransfer.getData('text/plain'));
                        if (fromIndex !== index && !isNaN(fromIndex)) {
                            const draggedItem = currentListItems.splice(fromIndex, 1)[0];
                            currentListItems.splice(index, 0, draggedItem);
                            renderItems();
                        }
                    };
                    itemsContainer.appendChild(row);
                });
                feather.replace();
                applyListStyles();
            };
            renderItems();

        document.getElementById('btn-add-list-item').onclick = () => { currentListItems.push({ text: '', completed: false }); renderItems(); };
        document.getElementById('btn-back-lists').onclick = () => renderView('lists');
        document.getElementById('btn-save-list').onclick = () => {
            const title = titleInput.value;
            const now = new Date().toISOString();
            const categoryId = categorySelect.value;
            const style = {
                fontFamily: fontSelector.value,
                textColor: textColorOverride.value,
                bgColor: bgColorOverride.value
            };
            if (activeListId) {
                const idx = lists.findIndex(l => l.id === activeListId);
                lists[idx] = { ...lists[idx], title, categoryId, style, items: currentListItems, updatedAt: now };
            } else {
                const newList = { id: 'list_'+Date.now(), title, categoryId, style, items: currentListItems, createdAt: now, updatedAt: now };
                lists.unshift(newList); activeListId = newList.id;
            }
            saveLists();
            const btn = document.getElementById('btn-save-list');
            btn.innerHTML = `<i data-feather="check"></i> Saved`; feather.replace();
            setTimeout(() => { btn.innerHTML = `<i data-feather="save"></i> Save`; feather.replace(); }, 2000);
        };
        document.getElementById('btn-delete-list').onclick = () => {
            if(confirm("Delete this elegant list?")) {
                if(activeListId) { lists = lists.filter(l => l.id !== activeListId); saveLists(); }
                renderView('lists');
            }
        };
    };

    const initCalendarView = () => {
        let currentDate = new Date();
        const monthYearDisplay = document.getElementById('calendar-month-year');
        const calendarGrid = document.getElementById('calendar-grid');

        const renderCalendar = (date) => {
            calendarGrid.innerHTML = '';
            const year = date.getFullYear();
            const month = date.getMonth();
            monthYearDisplay.textContent = new Date(year, month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            const firstDay = new Date(year, month, 1).getDay();
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            
            for (let i=0; i<firstDay; i++) {
                const slot = document.createElement('div'); slot.className = 'calendar-day empty'; calendarGrid.appendChild(slot);
            }
            const todayStr = new Date().toDateString();
            for (let i=1; i<=daysInMonth; i++) {
                const slot = document.createElement('div'); slot.className = 'calendar-day';
                const dateStr = new Date(year, month, i).toDateString();
                if (dateStr === todayStr) slot.classList.add('today');
                
                const notesDay = notes.filter(n => new Date(n.updatedAt).toDateString() === dateStr);
                const listsDay = lists.filter(l => new Date(l.updatedAt).toDateString() === dateStr);
                const recsDay = recordings.filter(r => new Date(r.createdAt).toDateString() === dateStr);
                const getCatColor = (catId) => {
                    const cat = categories.find(c => c.id === catId);
                    return cat ? cat.color : 'var(--clr-beige)';
                };

                let indHTML = '';
                if(notesDay.length) notesDay.forEach(n => indHTML += `<span class="category-dot" style="background-color:${getCatColor(n.categoryId)}" title="Note: ${n.title}"></span>`);
                if(listsDay.length) listsDay.forEach(l => indHTML += `<span class="category-dot" style="background-color:${getCatColor(l.categoryId)}" title="List: ${l.title}"></span>`);
                if(recsDay.length) recsDay.forEach(r => indHTML += `<span class="category-dot" style="background-color:#888" title="Recording"></span>`);
                
                slot.innerHTML = `<div class="day-number">${i}</div><div class="day-indicators" style="position:relative; z-index:2; display:flex; flex-wrap:wrap; justify-content:center; gap:2px; margin-top:4px;">${indHTML}</div>`;
                
                slot.style.cursor = 'pointer';
                slot.onclick = () => {
                    currentSearchQuery = 'date:' + dateStr;
                    currentView = 'search';
                    renderView('search');
                };
                
                calendarGrid.appendChild(slot);
            }
            feather.replace();
        };
        renderCalendar(currentDate);
        document.getElementById('btn-prev-month').onclick = () => { currentDate.setMonth(currentDate.getMonth()-1); renderCalendar(currentDate); };
        document.getElementById('btn-next-month').onclick = () => { currentDate.setMonth(currentDate.getMonth()+1); renderCalendar(currentDate); };
    };

    const initRecordingsView = () => {
        const btnRecord = document.getElementById('btn-record');
        const btnStop = document.getElementById('btn-stop-recording');
        const statusDiv = document.getElementById('recording-status');
        const recordingsGrid = document.getElementById('recordings-grid');
        let mediaRecorder; let audioChunks = [];

        const renderRecordings = () => {
            recordingsGrid.innerHTML = '';
            recordings.forEach(rec => {
                const card = document.createElement('div'); card.className = 'recording-card';
                card.innerHTML = `
                    <div style="display:flex;justify-content:space-between;">
                        <h4>${rec.title || 'Voice Note'}</h4>
                        <button class="btn-delete-rec" data-id="${rec.id}" style="background:transparent;border:none;color:#ff6b6b;cursor:pointer;"><i data-feather="trash-2"></i></button>
                    </div>
                    <audio controls src="${URL.createObjectURL(rec.blob)}"></audio>
                    <small style="color:#aaa;">${new Date(rec.createdAt).toLocaleString()}</small>
                `;
                card.querySelector('.btn-delete-rec').onclick = () => {
                    if(confirm("Delete this recording?")) { deleteRecordingFromDB(rec.id); renderRecordings(); }
                };
                recordingsGrid.appendChild(card);
            });
            feather.replace();
        };
        renderRecordings();

        if (btnRecord && btnStop) {
            btnRecord.onclick = async () => {
                try {
                    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    mediaRecorder = new MediaRecorder(stream);
                    audioChunks = [];
                    mediaRecorder.ondataavailable = e => { if(e.data.size>0) audioChunks.push(e.data); };
                    mediaRecorder.onstop = () => {
                        const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
                        saveRecordingToDB({ id: 'rec_'+Date.now(), title: 'Recording '+(recordings.length+1), blob: audioBlob, createdAt: new Date().toISOString() });
                        renderRecordings();
                    };
                    mediaRecorder.start();
                    statusDiv.style.display = 'flex'; btnRecord.style.display = 'none';
                } catch (err) { alert('Microphone access denied.'); }
            };
            btnStop.onclick = () => {
                if(mediaRecorder && mediaRecorder.state==='recording') {
                    mediaRecorder.stop(); mediaRecorder.stream.getTracks().forEach(t=>t.stop());
                    statusDiv.style.display = 'none'; btnRecord.style.display = 'flex';
                }
            };
        }
    };

    const initSearchView = () => {
        const container = document.getElementById('search-results-container');
        if (!container) return;
        
        let matchedNotes = [];
        let matchedLists = [];
        
        if (currentSearchQuery.startsWith('date:')) {
            const dateQuery = currentSearchQuery.substring(5);
            const titleEl = document.querySelector('.date-display');
            if (titleEl) titleEl.textContent = `Entries for ${dateQuery}`;
            matchedNotes = notes.filter(n => new Date(n.updatedAt).toDateString() === dateQuery || new Date(n.createdAt).toDateString() === dateQuery);
            matchedLists = lists.filter(l => new Date(l.updatedAt).toDateString() === dateQuery || new Date(l.createdAt).toDateString() === dateQuery);
        } else {
            const q = currentSearchQuery.toLowerCase();
            const titleEl = document.querySelector('.date-display');
            if (titleEl) titleEl.textContent = `Search Results`;
            matchedNotes = notes.filter(n => (n.title||'').toLowerCase().includes(q) || (n.content||'').toLowerCase().includes(q));
            matchedLists = lists.filter(l => (l.title||'').toLowerCase().includes(q) || l.items.some(i => i.text.toLowerCase().includes(q)));
        }
        
        let html = '';
        if (matchedNotes.length===0 && matchedLists.length===0) { container.innerHTML = `<div style="text-align:center; padding:3rem; color:#888;">No results</div>`; return; }
        if (matchedNotes.length>0) {
            html += `<h3>Notes</h3>`;
            matchedNotes.forEach(n => html += `<div class="search-result-item" data-type="note" data-id="${n.id}"><strong><i data-feather="file-text"></i> ${n.title}</strong></div>`);
        }
        if (matchedLists.length>0) {
            html += `<h3 style="margin-top:1.5rem;">Lists</h3>`;
            matchedLists.forEach(l => html += `<div class="search-result-item" data-type="list" data-id="${l.id}"><strong><i data-feather="check-square"></i> ${l.title}</strong></div>`);
        }
        container.innerHTML = html; feather.replace();
        container.querySelectorAll('.search-result-item').forEach(item => {
            item.onclick = () => {
                const id = item.getAttribute('data-id');
                if (item.getAttribute('data-type') === 'note') { activeNoteId = id; renderView('note-editor'); } 
                else { activeListId = id; renderView('list-editor'); }
            };
        });
    };

    const initSettingsView = () => {
        const themeSelector = document.getElementById('setting-theme');
        const customColorsContainer = document.getElementById('setting-custom-colors');
        const fontSelector = document.getElementById('setting-default-font');
        const accountStatus = document.getElementById('setting-account-status');
        const btnAuth = document.getElementById('btn-settings-auth');
        
        const currentTheme = settings.theme || (settings.darkMode ? 'dark' : 'default');
        themeSelector.value = currentTheme;
        fontSelector.value = settings.defaultFont;
        
        if (customColorsContainer) {
            customColorsContainer.style.display = currentTheme === 'custom' ? 'flex' : 'none';

            if (settings.customColors) {
                document.getElementById('color-bg-primary').value = settings.customColors.bgPrimary;
                document.getElementById('color-card-bg').value = settings.customColors.cardBg;
                document.getElementById('color-text-primary').value = settings.customColors.textPrimary;
                document.getElementById('color-accent').value = settings.customColors.accent;
            }

            const saveCustomColors = () => {
                settings.customColors = {
                    bgPrimary: document.getElementById('color-bg-primary').value,
                    cardBg: document.getElementById('color-card-bg').value,
                    textPrimary: document.getElementById('color-text-primary').value,
                    accent: document.getElementById('color-accent').value
                };
                saveSettings();
            };

            document.querySelectorAll('#setting-custom-colors input').forEach(input => {
                input.addEventListener('change', saveCustomColors);
            });

            themeSelector.addEventListener('change', (e) => {
                settings.theme = e.target.value;
                settings.darkMode = e.target.value === 'dark';
                customColorsContainer.style.display = settings.theme === 'custom' ? 'flex' : 'none';
                if (settings.theme === 'custom' && !settings.customColors) saveCustomColors();
                saveSettings();
            });
        } else {
            themeSelector.addEventListener('change', (e) => {
                settings.theme = e.target.value;
                settings.darkMode = e.target.value === 'dark';
                saveSettings();
            });
        }

        fontSelector.addEventListener('change', (e) => {
            settings.defaultFont = e.target.value;
            saveSettings();
        });

        // Category Manager
        const categoriesList = document.getElementById('categories-list');
        if (categoriesList) {
            const renderCategories = () => {
                categoriesList.innerHTML = '';
                categories.forEach(cat => {
                    const div = document.createElement('div');
                    div.style.display = 'flex'; div.style.alignItems = 'center'; div.style.justifyContent = 'space-between';
                    div.style.padding = '0.5rem'; div.style.background = 'var(--clr-bone)'; div.style.borderRadius = 'var(--radius-sm)';
                    div.innerHTML = `
                        <div style="display:flex; align-items:center; gap:0.5rem;">
                            <span style="width:16px; height:16px; border-radius:50%; background-color:${cat.color}; display:inline-block;"></span>
                            <span>${cat.name}</span>
                        </div>
                        <button class="btn-delete-cat" data-id="${cat.id}" style="background:transparent; border:none; color:#ff6b6b; cursor:pointer;"><i data-feather="trash-2"></i></button>
                    `;
                    categoriesList.appendChild(div);
                });
                feather.replace();
                document.querySelectorAll('.btn-delete-cat').forEach(btn => {
                    btn.onclick = () => {
                        const id = btn.getAttribute('data-id');
                        categories = categories.filter(c => c.id !== id);
                        saveCategories(); renderCategories();
                    };
                });
            };
            renderCategories();

            document.getElementById('btn-add-cat').onclick = () => {
                const nameInput = document.getElementById('new-cat-name');
                const colorInput = document.getElementById('new-cat-color');
                const name = nameInput.value.trim();
                if (name) {
                    categories.push({ id: 'cat_' + Date.now(), name, color: colorInput.value });
                    saveCategories();
                    nameInput.value = '';
                    renderCategories();
                }
            };
        }
        
        if (currentUser === 'local') {
            accountStatus.textContent = 'Not signed in. Using local device storage.';
            btnAuth.innerHTML = '<i data-feather="log-in"></i> Sign In';
            btnAuth.onclick = () => renderView('auth');
        } else {
            accountStatus.textContent = `Signed in as: ${currentUser}`;
            btnAuth.innerHTML = '<i data-feather="log-out"></i> Sign Out';
            btnAuth.onclick = async () => {
                localStorage.removeItem('lumiere_currentUser');
                currentUser = 'local';
                loadDataForUser();
                applySettings();
                await initDB();
                renderView('settings');
            };
        }
        feather.replace();
    };

    const initCategoriesView = () => {
        const container = document.getElementById('categories-content-container');
        if (!container) return;
        container.innerHTML = '';

        if (categories.length === 0) {
            container.innerHTML = `<div style="text-align:center; padding:3rem; color:#888;">No categories created yet. Go to Settings to create some!</div>`;
            return;
        }

        let fullHTML = '';
        categories.forEach(cat => {
            const catNotes = notes.filter(n => n.categoryId === cat.id);
            const catLists = lists.filter(l => l.categoryId === cat.id);
            const catRecs = recordings.filter(r => r.categoryId === cat.id);
            
            if (catNotes.length === 0 && catLists.length === 0 && catRecs.length === 0) {
                fullHTML += `
                    <div style="margin-bottom: 2rem;">
                        <h3 style="display:flex; align-items:center; gap:8px; border-bottom: 2px solid ${cat.color}; padding-bottom: 4px;">
                            <span class="category-dot" style="background-color: ${cat.color}"></span> ${cat.name}
                        </h3>
                        <p style="color:#888; font-style:italic; margin-top:8px;">No entries.</p>
                    </div>`;
                return;
            }

            let html = `
                <div style="margin-bottom: 2rem;">
                    <h3 style="display:flex; align-items:center; gap:8px; border-bottom: 2px solid ${cat.color}; padding-bottom: 4px;">
                        <span class="category-dot" style="background-color: ${cat.color}"></span> ${cat.name}
                    </h3>
                    <div style="margin-top: 1rem; display: flex; flex-direction: column; gap: 8px;">
            `;

            catNotes.forEach(n => {
                const dateStr = new Date(n.updatedAt).toLocaleDateString('en-GB');
                html += `<div class="search-result-item" data-type="note" data-id="${n.id}" style="position:relative; padding-bottom: 24px;">
                    <strong><i data-feather="file-text"></i> ${n.title || 'Untitled Note'}</strong>
                    <span style="position:absolute; bottom:6px; right:10px; font-size:0.7rem; color:#999;">${dateStr}</span>
                </div>`;
            });
            catLists.forEach(l => {
                const dateStr = new Date(l.updatedAt).toLocaleDateString('en-GB');
                html += `<div class="search-result-item" data-type="list" data-id="${l.id}" style="position:relative; padding-bottom: 24px;">
                    <strong><i data-feather="check-square"></i> ${l.title || 'Untitled List'}</strong>
                    <span style="position:absolute; bottom:6px; right:10px; font-size:0.7rem; color:#999;">${dateStr}</span>
                </div>`;
            });
            catRecs.forEach(r => {
                const dateStr = new Date(r.createdAt).toLocaleDateString('en-GB');
                html += `<div class="search-result-item" data-type="rec" data-id="${r.id}" style="position:relative; padding-bottom: 24px;">
                    <strong><i data-feather="mic"></i> ${r.title || 'Recording'}</strong>
                    <span style="position:absolute; bottom:6px; right:10px; font-size:0.7rem; color:#999;">${dateStr}</span>
                </div>`;
            });

            html += `</div></div>`;
            fullHTML += html;
        });
        
        container.innerHTML = fullHTML;
        feather.replace();

        container.querySelectorAll('.search-result-item').forEach(item => {
            item.onclick = () => {
                const id = item.getAttribute('data-id');
                const type = item.getAttribute('data-type');
                if (type === 'note') { activeNoteId = id; renderView('note-editor'); }
                else if (type === 'list') { activeListId = id; renderView('list-editor'); }
                else if (type === 'rec') { renderView('recordings'); }
            };
        });
    };

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            navLinks.forEach(l => l.classList.remove('active'));
            e.currentTarget.classList.add('active');
            const view = e.currentTarget.getAttribute('data-view');
            if(view !== currentView) {
                currentView = view;
                renderView(view);
            }
        });
    });

    // Start App
    loadDataForUser();
    applySettings();
    initDB().then(() => {
        renderView('home');
    });
});
