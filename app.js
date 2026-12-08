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

    let activeViewCleanup = null;

    const renderView = (viewName) => {
        if (activeViewCleanup) {
            activeViewCleanup();
            activeViewCleanup = null;
        }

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

    const NOTE_FONTS = [
        { value: 'default', label: 'Default Font' },
        { value: "'Arial', sans-serif", label: 'Arial' },
        { value: "'Bubblegum Sans', cursive", label: 'Bubble Cursive' },
        { value: "'Playfair Display', serif", label: 'Playfair Display' },
        { value: "'Cormorant Garamond', serif", label: 'Cormorant Garamond' },
        { value: "'Parisienne', cursive", label: 'Parisienne' },
        { value: "'Poppins', sans-serif", label: 'Poppins' },
        { value: "'Quicksand', sans-serif", label: 'Quicksand' },
        { value: "'Sacramento', cursive", label: 'Sacramento' },
        { value: "'Dancing Script', cursive", label: 'Dancing Script' },
        { value: "'Libre Baskerville', serif", label: 'Libre Baskerville' }
    ];

    const NOTE_FONT_SIZES = ['12px', '14px', '16px', '18px', '20px', '24px', '28px', '32px', '36px', '40px', '48px'];

    const NOTE_BACKGROUNDS = [
        { value: 'default', label: 'None (Card Color)' },
        { value: 'linen', label: 'Vintage Linen' },
        { value: 'dark', label: 'Midnight Black' },
        { value: 'watercolor', label: 'Watercolor' },
        { value: 'custom', label: 'Custom Image...' }
    ];

    const NOTE_TEXT_SWATCHES = ['#1f1f1f', '#4a4a4a', '#ffffff', '#a0783a', '#9e5a5a', '#2d3d63'];
    const NOTE_BG_SWATCHES = ['#fffdfc', '#f6f1e8', '#f9ecec', '#eef3f7', '#2a2a2a', '#121b36'];

    const initNotesView = () => {
        document.getElementById('btn-new-note').addEventListener('click', () => {
            activeNoteId = null;
            renderView('note-editor');
        });
        const notesGrid = document.getElementById('notes-grid');
        notes.forEach(note => {
            const card = document.createElement('div');
            card.className = `note-card bg-${note.background || 'default'}`;
            if(note.background === 'custom' && note.customBg) {
                card.style.backgroundImage = `url(${note.customBg})`;
                card.style.backgroundSize = 'cover';
            }
            if (note.style && note.style.bgColor) {
                card.style.backgroundColor = note.style.bgColor;
            }
            const titleFont = (note.titleFont && note.titleFont !== 'default')
                ? note.titleFont
                : ((note.font && note.font !== 'default') ? note.font : 'inherit');
            const bodyFont = (note.font && note.font !== 'default') ? note.font : 'inherit';
            card.innerHTML = `
                <h4 style="font-family:${titleFont}; color:${note.titleColor || 'inherit'}">${note.title || 'Untitled'}</h4>
                <p style="font-family:${bodyFont}; color:${note.textColor || 'inherit'}">${note.content.replace(/<[^>]+>/g, ' ').substring(0, 150)}</p>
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
        const contentInput = document.getElementById('note-content-input');
        const editorContainer = document.querySelector('.editor-container');
        const imageToolbar = document.getElementById('image-manipulation-toolbar');

        // Title & Category Popover Elements
        const btnCategory = document.getElementById('btn-note-category');
        const categoryDot = document.getElementById('note-category-dot');
        const categoryList = document.getElementById('note-category-list');

        const btnTitleStyle = document.getElementById('btn-note-title-style');
        const titleColorIndicator = document.getElementById('note-title-color-indicator');
        const titleColorPicker = document.getElementById('note-title-color-picker');
        const titleSwatches = document.getElementById('note-title-swatches');
        const titleFontList = document.getElementById('note-title-font-list');
        const btnResetTitleColor = document.getElementById('btn-reset-title-color');

        // Formatting & Text Style Elements
        const formatBtns = document.querySelectorAll('.editor-toolbar button[data-cmd]');
        const btnTextColor = document.getElementById('btn-note-text-color');
        const textColorIndicator = document.getElementById('note-text-color-indicator');
        const textColorPicker = document.getElementById('note-text-color-picker');
        const textSwatches = document.getElementById('note-text-swatches');
        const btnResetTextColor = document.getElementById('btn-reset-text-color');

        const btnFont = document.getElementById('btn-note-font');
        const fontList = document.getElementById('note-font-list');

        const btnFontSize = document.getElementById('btn-note-font-size');
        const fontSizeList = document.getElementById('note-font-size-list');

        // Media, Stickers & Background Elements
        const imageInput = document.getElementById('note-image-input');
        const btnStickers = document.getElementById('btn-toggle-stickers');
        const stickerPanel = document.getElementById('sticker-panel');
        const stickerUpload = document.getElementById('sticker-upload-input');

        const btnBackground = document.getElementById('btn-note-background');
        const bgDot = document.getElementById('note-bg-dot');
        const bgColorOverride = document.getElementById('note-bg-color-override');
        const bgSwatches = document.getElementById('note-bg-swatches');
        const btnResetBgColor = document.getElementById('btn-reset-bg-color');
        const bgList = document.getElementById('note-bg-list');
        const bgInput = document.getElementById('note-bg-input');
        const bgOpacity = document.getElementById('note-bg-opacity');
        const bgOpacityValue = document.getElementById('note-bg-opacity-value');

        // Editor State
        let currentCategoryId = '';
        let currentTitleFont = 'default';
        let currentTitleColor = '';
        let currentBodyFont = 'default';
        let currentBodyFontSize = '16px';
        let currentTextColor = '';
        let currentBg = 'default';
        let currentBgColor = '';
        let customBgData = null;
        let currentOpacity = 1;
        let currentStickers = [];

        let selectedImage = null;
        let selectedStickerObj = null;

        if (activeNoteId) {
            const existingNote = notes.find(n => n.id === activeNoteId);
            if (existingNote) {
                titleInput.value = existingNote.title || '';
                contentInput.innerHTML = existingNote.content || '';
                currentCategoryId = existingNote.categoryId || '';
                currentBg = existingNote.background === 'none' ? 'default' : (existingNote.background || 'default');
                customBgData = existingNote.customBg || null;
                currentOpacity = existingNote.bgOpacity !== undefined ? existingNote.bgOpacity : 1;
                currentStickers = existingNote.stickers ? JSON.parse(JSON.stringify(existingNote.stickers)) : [];
                currentBodyFont = existingNote.font || 'default';
                currentBodyFontSize = existingNote.fontSize || '16px';
                currentTitleFont = existingNote.titleFont || (existingNote.font && existingNote.font !== 'default' ? existingNote.font : 'default');
                currentTitleColor = existingNote.titleColor || '';
                currentTextColor = existingNote.textColor || '';
                currentBgColor = (existingNote.style && existingNote.style.bgColor) ? existingNote.style.bgColor : '';
            }
        }

        // --- Popover Management ---
        const popoverPairs = [
            { btn: btnCategory, pop: document.getElementById('popover-note-category') },
            { btn: btnTitleStyle, pop: document.getElementById('popover-note-title-style') },
            { btn: btnTextColor, pop: document.getElementById('popover-note-text-color') },
            { btn: btnFont, pop: document.getElementById('popover-note-font') },
            { btn: btnFontSize, pop: document.getElementById('popover-note-font-size') },
            { btn: btnStickers, pop: document.getElementById('popover-note-stickers') },
            { btn: btnBackground, pop: document.getElementById('popover-note-background') }
        ];

        const positionPopover = (triggerBtn, popover) => {
            const triggerRect = triggerBtn.getBoundingClientRect();
            const popRect = popover.getBoundingClientRect();
            const margin = 12;

            let top = triggerRect.bottom + 8;
            if (top + popRect.height > window.innerHeight - margin) {
                top = Math.max(margin, triggerRect.top - popRect.height - 8);
            }

            let left = triggerRect.left;
            if (left + popRect.width > window.innerWidth - margin) {
                left = triggerRect.right - popRect.width;
            }
            left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));

            popover.style.top = `${top}px`;
            popover.style.left = `${left}px`;
        };

        const closeAllPopovers = (exceptPopover = null) => {
            popoverPairs.forEach(({ btn, pop }) => {
                if (!btn || !pop) return;
                if (pop !== exceptPopover) {
                    pop.classList.remove('open');
                    btn.classList.remove('active');
                    btn.setAttribute('aria-expanded', 'false');
                }
            });
        };

        popoverPairs.forEach(({ btn, pop }) => {
            if (!btn || !pop) return;
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const isOpen = pop.classList.contains('open');
                closeAllPopovers(isOpen ? null : pop);
                if (!isOpen) {
                    pop.classList.add('open');
                    btn.classList.add('active');
                    btn.setAttribute('aria-expanded', 'true');
                    positionPopover(btn, pop);
                }
            });
            pop.addEventListener('click', (e) => e.stopPropagation());
        });

        const handleDocumentClick = (e) => {
            if (!e.target.closest('.tool-popover') && !e.target.closest('.tool-trigger-btn')) {
                closeAllPopovers();
            }
        };
        const handleDocumentKeydown = (e) => {
            if (e.key === 'Escape') {
                closeAllPopovers();
                clearImageSelection();
            }
        };
        const handleWindowResize = () => {
            const activePair = popoverPairs.find(({ pop }) => pop && pop.classList.contains('open'));
            if (activePair) positionPopover(activePair.btn, activePair.pop);
            if (imageToolbar && imageToolbar.style.display !== 'none') positionImageToolbar();
        };

        document.addEventListener('click', handleDocumentClick);
        document.addEventListener('keydown', handleDocumentKeydown);
        window.addEventListener('resize', handleWindowResize);

        activeViewCleanup = () => {
            document.removeEventListener('click', handleDocumentClick);
            document.removeEventListener('keydown', handleDocumentKeydown);
            window.removeEventListener('resize', handleWindowResize);
        };

        // --- Reusable Swatches Helper ---
        const renderSwatches = (container, colors, activeColor, onSelect) => {
            if (!container) return;
            container.innerHTML = '';
            colors.forEach(hex => {
                const swatch = document.createElement('button');
                swatch.type = 'button';
                swatch.className = `color-swatch-btn${activeColor && activeColor.toLowerCase() === hex.toLowerCase() ? ' active' : ''}`;
                swatch.style.backgroundColor = hex;
                swatch.title = hex;
                swatch.addEventListener('click', () => onSelect(hex));
                container.appendChild(swatch);
            });
        };

        // --- Category Rendering & Sync ---
        const applyCategory = () => {
            const selectedCat = categories.find(c => c.id === currentCategoryId);
            if (selectedCat) {
                categoryDot.style.display = 'block';
                categoryDot.style.backgroundColor = selectedCat.color;
                btnCategory.title = `Category: ${selectedCat.name}`;
            } else {
                categoryDot.style.display = 'none';
                btnCategory.title = 'Category';
            }

            categoryList.innerHTML = '';
            const options = [{ id: '', name: 'No Category', color: 'transparent' }, ...categories];
            options.forEach(cat => {
                const optBtn = document.createElement('button');
                optBtn.type = 'button';
                const isActive = cat.id === currentCategoryId;
                optBtn.className = `tool-popover-option${isActive ? ' active' : ''}`;
                const dotHTML = cat.id
                    ? `<span class="category-dot" style="background-color:${cat.color}; margin:0;"></span>`
                    : `<span class="category-dot" style="border:1px dashed var(--clr-beige); background:transparent; margin:0;"></span>`;
                optBtn.innerHTML = `
                    <span class="tool-option-left">${dotHTML}<span>${cat.name}</span></span>
                    ${isActive ? '<i data-feather="check" style="width:14px;height:14px;"></i>' : ''}
                `;
                optBtn.addEventListener('click', () => {
                    currentCategoryId = cat.id;
                    applyCategory();
                    closeAllPopovers();
                });
                categoryList.appendChild(optBtn);
            });
            feather.replace();
        };

        // --- Title Styling Rendering & Sync ---
        const applyTitleStyle = () => {
            titleInput.style.fontFamily = currentTitleFont === 'default' ? '' : currentTitleFont;
            titleInput.style.color = currentTitleColor || '';
            titleColorPicker.value = currentTitleColor || '#1f1f1f';
            titleColorIndicator.style.backgroundColor = currentTitleColor || 'var(--clr-black)';

            renderSwatches(titleSwatches, NOTE_TEXT_SWATCHES, currentTitleColor, (hex) => {
                currentTitleColor = hex;
                applyTitleStyle();
            });

            titleFontList.innerHTML = '';
            NOTE_FONTS.forEach(f => {
                const isActive = currentTitleFont === f.value;
                const optBtn = document.createElement('button');
                optBtn.type = 'button';
                optBtn.className = `tool-popover-option${isActive ? ' active' : ''}`;
                optBtn.innerHTML = `
                    <span class="tool-option-left" style="font-family:${f.value === 'default' ? 'var(--font-heading)' : f.value};">${f.value === 'default' ? 'Default (Heading)' : f.label}</span>
                    ${isActive ? '<i data-feather="check" style="width:14px;height:14px;"></i>' : ''}
                `;
                optBtn.addEventListener('click', () => {
                    currentTitleFont = f.value;
                    applyTitleStyle();
                });
                titleFontList.appendChild(optBtn);
            });
            feather.replace();
        };

        titleColorPicker.addEventListener('input', (e) => {
            currentTitleColor = e.target.value;
            applyTitleStyle();
        });
        btnResetTitleColor.addEventListener('click', () => {
            currentTitleColor = '';
            applyTitleStyle();
        });

        // --- Body Text Color, Font, Font Size ---
        const applyTextColor = () => {
            contentInput.style.color = currentTextColor || '';
            textColorPicker.value = currentTextColor || '#1f1f1f';
            textColorIndicator.style.backgroundColor = currentTextColor || 'var(--clr-black)';
            renderSwatches(textSwatches, NOTE_TEXT_SWATCHES, currentTextColor, (hex) => {
                currentTextColor = hex;
                applyTextColor();
            });
        };

        textColorPicker.addEventListener('input', (e) => {
            currentTextColor = e.target.value;
            applyTextColor();
        });
        btnResetTextColor.addEventListener('click', () => {
            currentTextColor = '';
            applyTextColor();
        });

        const applyBodyFont = () => {
            contentInput.style.fontFamily = currentBodyFont === 'default' ? 'inherit' : currentBodyFont;
            const activeFontObj = NOTE_FONTS.find(f => f.value === currentBodyFont);
            btnFont.title = activeFontObj ? `Font: ${activeFontObj.label}` : 'Font Family';

            fontList.innerHTML = '';
            NOTE_FONTS.forEach(f => {
                const isActive = currentBodyFont === f.value;
                const optBtn = document.createElement('button');
                optBtn.type = 'button';
                optBtn.className = `tool-popover-option${isActive ? ' active' : ''}`;
                optBtn.innerHTML = `
                    <span class="tool-option-left" style="font-family:${f.value === 'default' ? 'inherit' : f.value};">${f.label}</span>
                    ${isActive ? '<i data-feather="check" style="width:14px;height:14px;"></i>' : ''}
                `;
                optBtn.addEventListener('click', () => {
                    currentBodyFont = f.value;
                    applyBodyFont();
                    closeAllPopovers();
                });
                fontList.appendChild(optBtn);
            });
            feather.replace();
        };

        const applyBodyFontSize = () => {
            contentInput.style.fontSize = currentBodyFontSize;
            btnFontSize.title = `Font Size: ${currentBodyFontSize}`;

            fontSizeList.innerHTML = '';
            NOTE_FONT_SIZES.forEach(size => {
                const isActive = currentBodyFontSize === size;
                const optBtn = document.createElement('button');
                optBtn.type = 'button';
                optBtn.className = `tool-size-option${isActive ? ' active' : ''}`;
                optBtn.textContent = size;
                optBtn.addEventListener('click', () => {
                    currentBodyFontSize = size;
                    applyBodyFontSize();
                    closeAllPopovers();
                });
                fontSizeList.appendChild(optBtn);
            });
        };

        // --- Background (Color, Pattern/Image, Opacity) ---
        const applyBackground = () => {
            editorContainer.className = 'editor-container';
            if (currentBg !== 'custom') {
                editorContainer.classList.add(`bg-${currentBg}`);
                editorContainer.style.setProperty('--bg-image', 'none');
            } else if (customBgData) {
                editorContainer.style.setProperty('--bg-image', `url(${customBgData})`);
            }
            editorContainer.style.setProperty('--bg-opacity', currentOpacity);
            editorContainer.style.backgroundColor = currentBgColor || '';
            bgColorOverride.value = currentBgColor || '#fffdfc';
            bgOpacity.value = currentOpacity;
            bgOpacityValue.textContent = `${Math.round(parseFloat(currentOpacity) * 100)}%`;

            if (currentBgColor || (currentBg && currentBg !== 'default')) {
                bgDot.style.display = 'block';
                bgDot.style.backgroundColor = currentBgColor || 'var(--clr-rose-gold)';
            } else {
                bgDot.style.display = 'none';
            }

            renderSwatches(bgSwatches, NOTE_BG_SWATCHES, currentBgColor, (hex) => {
                currentBgColor = hex;
                if (currentBg !== 'default' && currentBg !== 'custom') currentBg = 'default';
                applyBackground();
            });

            bgList.innerHTML = '';
            NOTE_BACKGROUNDS.forEach(bg => {
                const isActive = currentBg === bg.value;
                const optBtn = document.createElement('button');
                optBtn.type = 'button';
                optBtn.className = `tool-popover-option${isActive ? ' active' : ''}`;
                const iconName = bg.value === 'custom' ? 'upload' : (bg.value === 'default' ? 'square' : 'image');
                optBtn.innerHTML = `
                    <span class="tool-option-left"><i data-feather="${iconName}" style="width:14px;height:14px;"></i><span>${bg.label}</span></span>
                    ${isActive ? '<i data-feather="check" style="width:14px;height:14px;"></i>' : ''}
                `;
                optBtn.addEventListener('click', () => {
                    if (bg.value === 'custom') {
                        bgInput.click();
                    } else {
                        currentBg = bg.value;
                        applyBackground();
                    }
                });
                bgList.appendChild(optBtn);
            });
            feather.replace();
        };

        bgColorOverride.addEventListener('input', (e) => {
            currentBgColor = e.target.value;
            if (currentBg !== 'default' && currentBg !== 'custom') currentBg = 'default';
            applyBackground();
        });
        btnResetBgColor.addEventListener('click', () => {
            currentBgColor = '';
            applyBackground();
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

        // Initial Render of Controls
        applyCategory();
        applyTitleStyle();
        applyTextColor();
        applyBodyFont();
        applyBodyFontSize();
        applyBackground();

        // --- Formatting Toggle Buttons ---
        const updateFormatButtonStates = () => {
            formatBtns.forEach(btn => {
                const cmd = btn.getAttribute('data-cmd');
                let isActive = false;
                try {
                    isActive = document.queryCommandState(cmd);
                } catch (err) {
                    isActive = false;
                }
                btn.classList.toggle('active', isActive);
            });
        };

        formatBtns.forEach(btn => {
            btn.addEventListener('mousedown', (e) => e.preventDefault());
            btn.addEventListener('click', () => {
                const cmd = btn.getAttribute('data-cmd');
                document.execCommand(cmd, false, null);
                contentInput.focus();
                updateFormatButtonStates();
            });
        });

        contentInput.addEventListener('keyup', updateFormatButtonStates);
        contentInput.addEventListener('mouseup', updateFormatButtonStates);

        // --- Stickers & Images ---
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

        const placeSticker = (src, type, x, y) => {
            currentStickers.push({
                id: 'stk_' + Date.now(),
                type, src,
                x, y,
                width: 60, rotation: 0
            });
            renderStickers();
        };

        const setupStickerDrags = () => {
            stickerPanel.querySelectorAll('.sticker-emoji').forEach(s => {
                s.ondragstart = e => {
                    e.dataTransfer.setData('sticker-src', s.src || s.textContent);
                    e.dataTransfer.setData('sticker-type', s.src ? 'img' : 'text');
                };
                s.onclick = () => {
                    const rect = editorContainer.getBoundingClientRect();
                    const offset = (currentStickers.length % 5) * 16;
                    const x = Math.max(20, Math.round(rect.width / 2 - 30 + offset));
                    const y = Math.max(80, Math.round(rect.height / 2 - 30 + offset));
                    placeSticker(s.src || s.textContent, s.src ? 'img' : 'text', x, y);
                    closeAllPopovers();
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
                img.style.width = '42px';
                stickerPanel.insertBefore(img, document.getElementById('btn-upload-sticker'));
                setupStickerDrags();
            }
        });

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
                placeSticker(src, type, e.clientX - rect.left - 30, e.clientY - rect.top - 30);
                closeAllPopovers();
            }
        };
        
        editorContainer.addEventListener('dragover', handleStickerDragOver, true);
        editorContainer.addEventListener('drop', handleStickerDrop, true);
        
        renderStickers();

        const layoutGroup = document.getElementById('img-layout-group');
        const moveGroup = document.getElementById('img-move-group');
        const alignBtns = layoutGroup ? layoutGroup.querySelectorAll('button[data-align]') : [];
        const btnMoveUp = document.getElementById('img-tool-move-up');
        const btnMoveDown = document.getElementById('img-tool-move-down');

        const scaleInput = document.getElementById('img-scale-input');
        const rotInput = document.getElementById('img-rot-input');
        const btnResetScale = document.getElementById('img-tool-reset-scale');
        const btnResetRot = document.getElementById('img-tool-reset-rot');

        const IMG_MIN_SCALE = 10;
        const IMG_MAX_SCALE = 300;
        const IMG_SCALE_STEP = 10;
        const IMG_MIN_ROT = -360;
        const IMG_MAX_ROT = 360;
        const IMG_ROT_STEP = 15;
        const STICKER_BASE_WIDTH = 60;

        let draggedInlineImg = null;
        let savedContentRange = null;

        const saveContentSelection = () => {
            const sel = window.getSelection();
            if (sel && sel.rangeCount > 0 && contentInput.contains(sel.anchorNode)) {
                savedContentRange = sel.getRangeAt(0).cloneRange();
            }
        };
        contentInput.addEventListener('keyup', saveContentSelection);
        contentInput.addEventListener('mouseup', saveContentSelection);
        contentInput.addEventListener('input', saveContentSelection);
        contentInput.addEventListener('blur', saveContentSelection);

        const isBlockElement = (node) => {
            return node && node.nodeType === Node.ELEMENT_NODE &&
                /^(DIV|P|H[1-6]|UL|OL|BLOCKQUOTE|PRE|HR|IMG|SECTION|ARTICLE)$/i.test(node.tagName);
        };

        const isSpacerNode = (node) => {
            if (!node) return true;
            if (node.nodeType === Node.TEXT_NODE) return !node.textContent.trim();
            if (node.nodeType === Node.ELEMENT_NODE) {
                if (node.tagName === 'IMG') return false;
                if (node.tagName === 'BR') return true;
                return !node.textContent.trim() && !node.querySelector('img');
            }
            return false;
        };

        const getContentUnits = () => {
            const units = [];
            let currentInline = [];
            const flushInline = () => {
                if (currentInline.some(n => !isSpacerNode(n))) {
                    units.push({ nodes: currentInline, isImg: false });
                }
                currentInline = [];
            };

            Array.from(contentInput.childNodes).forEach(node => {
                if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'IMG') {
                    flushInline();
                    units.push({ nodes: [node], isImg: true });
                } else if (isBlockElement(node)) {
                    flushInline();
                    if (!isSpacerNode(node)) {
                        units.push({ nodes: [node], isImg: false });
                    }
                } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'BR') {
                    currentInline.push(node);
                    flushInline();
                } else {
                    currentInline.push(node);
                }
            });
            flushInline();
            return units;
        };

        const ensureCleanBreakBeforeImage = (img) => {
            const prev = img.previousSibling;
            if (prev && prev.nodeType === Node.TEXT_NODE && prev.textContent.trim() !== '') {
                contentInput.insertBefore(document.createElement('br'), img);
            } else if (prev && prev.nodeType === Node.ELEMENT_NODE && prev.tagName !== 'BR' && !isBlockElement(prev)) {
                contentInput.insertBefore(document.createElement('br'), img);
            }
        };

        const ensureTrailingEditableLine = () => {
            const last = contentInput.lastElementChild;
            if (last && last.tagName === 'IMG') {
                const line = document.createElement('div');
                line.innerHTML = '<br>';
                contentInput.appendChild(line);
            }
        };

        const liftImageToBlockLevel = (img, preferSide = 'before') => {
            if (!img || !contentInput.contains(img)) return;
            if (img.parentElement === contentInput) {
                ensureCleanBreakBeforeImage(img);
                return;
            }
            let topBlock = img.parentElement;
            while (topBlock && topBlock.parentElement !== contentInput) {
                topBlock = topBlock.parentElement;
            }
            if (!topBlock) return;

            const siblings = Array.from(topBlock.childNodes).filter(n => n !== img && !isSpacerNode(n));
            if (siblings.length === 0) {
                contentInput.insertBefore(img, topBlock);
                topBlock.remove();
            } else {
                img.remove();
                if (preferSide === 'after') {
                    topBlock.after(img);
                } else {
                    contentInput.insertBefore(img, topBlock);
                }
            }
            ensureCleanBreakBeforeImage(img);
        };

        const getImageAlignment = (img) => {
            if (!img) return 'block';
            if (img.classList.contains('note-img-left') || img.dataset.align === 'left') return 'left';
            if (img.classList.contains('note-img-right') || img.dataset.align === 'right') return 'right';
            return 'block';
        };

        const updateAlignmentButtons = (img) => {
            const align = getImageAlignment(img);
            alignBtns.forEach(btn => {
                btn.classList.toggle('active', btn.getAttribute('data-align') === align);
            });
        };

        const updateMoveButtonsState = (img) => {
            if (!btnMoveUp || !btnMoveDown || !img) return;
            const units = getContentUnits();
            const imgUnitIndex = units.findIndex(u => u.nodes.includes(img) || u.nodes.some(n => n.contains && n.contains(img)));
            btnMoveUp.disabled = imgUnitIndex <= 0;
            btnMoveDown.disabled = imgUnitIndex === -1 || imgUnitIndex >= units.length - 1;
        };

        const setImageAlignment = (img, align) => {
            if (!img) return;
            img.classList.remove('note-img-left', 'note-img-right', 'note-img-block');
            img.classList.add(`note-img-${align}`);
            img.dataset.align = align;
            liftImageToBlockLevel(img, 'before');
            updateAlignmentButtons(img);
            updateMoveButtonsState(img);
            positionImageToolbar();
        };

        const moveImage = (img, direction) => {
            if (!img) return;
            liftImageToBlockLevel(img, direction < 0 ? 'before' : 'after');
            const units = getContentUnits();
            const idx = units.findIndex(u => u.nodes[0] === img);
            if (idx === -1) return;

            const targetIdx = idx + direction;
            if (targetIdx < 0 || targetIdx >= units.length) return;

            const targetUnit = units[targetIdx];
            if (direction < 0) {
                contentInput.insertBefore(img, targetUnit.nodes[0]);
            } else {
                const lastNode = targetUnit.nodes[targetUnit.nodes.length - 1];
                lastNode.after(img);
            }
            ensureCleanBreakBeforeImage(img);
            ensureTrailingEditableLine();
            updateMoveButtonsState(img);
            img.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            positionImageToolbar();
        };

        const getUnitTopBottom = (unit) => {
            const first = unit.nodes[0];
            const last = unit.nodes[unit.nodes.length - 1];
            if (unit.nodes.length === 1 && first.nodeType === Node.ELEMENT_NODE) {
                const r = first.getBoundingClientRect();
                return { top: r.top, bottom: r.bottom };
            }
            const range = document.createRange();
            range.setStartBefore(first);
            range.setEndAfter(last);
            const r = range.getBoundingClientRect();
            return { top: r.top, bottom: r.bottom };
        };

        document.getElementById('btn-insert-image').addEventListener('click', () => imageInput.click());
        imageInput.addEventListener('change', async (e) => {
            if (e.target.files[0]) {
                const b64 = await fileToBase64(e.target.files[0]);
                const img = document.createElement('img');
                img.src = b64;
                img.className = 'note-img-block';
                img.dataset.align = 'block';
                img.draggable = true;

                let inserted = false;
                if (savedContentRange && contentInput.contains(savedContentRange.startContainer)) {
                    let node = savedContentRange.startContainer;
                    while (node && node.parentElement !== contentInput) {
                        node = node.parentElement;
                    }
                    if (node && node.parentElement === contentInput) {
                        if (isSpacerNode(node)) {
                            contentInput.insertBefore(img, node);
                        } else if (savedContentRange.startOffset === 0 && node === savedContentRange.startContainer) {
                            contentInput.insertBefore(img, node);
                        } else {
                            node.after(img);
                        }
                        inserted = true;
                    }
                }
                if (!inserted) {
                    contentInput.appendChild(img);
                }

                ensureCleanBreakBeforeImage(img);
                ensureTrailingEditableLine();
                attachImageListeners();

                img.onload = () => {
                    showImageToolbar(img, null);
                };
                if (img.complete) {
                    showImageToolbar(img, null);
                }
                imageInput.value = '';
            }
        });

        const clearImageSelection = () => {
            editorContainer.querySelectorAll('.img-selected').forEach(node => node.classList.remove('img-selected'));
            imageToolbar.style.display = 'none';
            selectedImage = null;
            selectedStickerObj = null;
        };

        const ensureImageBaseline = (img) => {
            if (!img.dataset.baseWidth) {
                const rawWidth = parseFloat(img.style.width) || img.clientWidth || img.naturalWidth || 240;
                img.dataset.baseWidth = String(Math.max(20, Math.round(rawWidth)));
            }
            if (!img.dataset.scale) {
                const base = parseFloat(img.dataset.baseWidth);
                const current = parseFloat(img.style.width) || img.clientWidth || base;
                const pct = Math.min(IMG_MAX_SCALE, Math.max(IMG_MIN_SCALE, Math.round((current / base) * 100)));
                img.dataset.scale = String(pct);
            }
            if (img.dataset.rotation === undefined) {
                img.dataset.rotation = '0';
            }
            if (!img.classList.contains('note-img-left') && !img.classList.contains('note-img-right') && !img.classList.contains('note-img-block')) {
                img.classList.add('note-img-block');
                img.dataset.align = 'block';
            }
        };

        const getSelectedTransform = () => {
            if (selectedStickerObj) {
                return {
                    scale: Math.min(IMG_MAX_SCALE, Math.max(IMG_MIN_SCALE, Math.round((selectedStickerObj.width / STICKER_BASE_WIDTH) * 100))),
                    rotation: Math.round(selectedStickerObj.rotation || 0)
                };
            }
            if (selectedImage) {
                ensureImageBaseline(selectedImage);
                return {
                    scale: parseInt(selectedImage.dataset.scale, 10) || 100,
                    rotation: parseInt(selectedImage.dataset.rotation, 10) || 0
                };
            }
            return { scale: 100, rotation: 0 };
        };

        const positionImageToolbar = () => {
            if (!selectedImage || imageToolbar.style.display === 'none') return;
            const rect = selectedImage.getBoundingClientRect();
            const edRect = editorContainer.getBoundingClientRect();
            const tbRect = imageToolbar.getBoundingClientRect();

            let top = rect.top - edRect.top - tbRect.height - 8;
            if (top < 8) {
                top = rect.bottom - edRect.top + 8;
            }
            top = Math.max(8, Math.min(top, edRect.height - tbRect.height - 8));

            let left = rect.left - edRect.left;
            left = Math.max(8, Math.min(left, edRect.width - tbRect.width - 8));

            imageToolbar.style.top = top + 'px';
            imageToolbar.style.left = left + 'px';
        };

        const applySelectedTransform = (nextScale, nextRot, syncInputs = true) => {
            if (!selectedImage) return;
            const clampedScale = Math.min(IMG_MAX_SCALE, Math.max(IMG_MIN_SCALE, Math.round(nextScale)));
            const clampedRot = Math.min(IMG_MAX_ROT, Math.max(IMG_MIN_ROT, Math.round(nextRot)));

            if (selectedStickerObj) {
                selectedStickerObj.width = Math.max(12, Math.round(STICKER_BASE_WIDTH * (clampedScale / 100)));
                selectedStickerObj.rotation = clampedRot;
                renderStickers();
                const updatedSticker = document.getElementById(selectedStickerObj.id);
                if (updatedSticker) {
                    selectedImage = updatedSticker;
                    selectedImage.classList.add('img-selected');
                }
            } else {
                ensureImageBaseline(selectedImage);
                const baseWidth = parseFloat(selectedImage.dataset.baseWidth);
                selectedImage.dataset.scale = String(clampedScale);
                selectedImage.style.width = Math.round(baseWidth * (clampedScale / 100)) + 'px';
                selectedImage.dataset.rotation = String(clampedRot);
                selectedImage.style.transform = `rotate(${clampedRot}deg)`;
            }

            if (syncInputs) {
                scaleInput.value = clampedScale;
                rotInput.value = clampedRot;
            }
            positionImageToolbar();
        };

        const showImageToolbar = (el, stkObj = null) => {
            if (!el) return;
            editorContainer.querySelectorAll('.img-selected').forEach(node => node.classList.remove('img-selected'));
            selectedImage = el;
            selectedStickerObj = stkObj;
            selectedImage.classList.add('img-selected');

            const isInlineImg = !stkObj;
            if (layoutGroup) layoutGroup.style.display = isInlineImg ? 'inline-flex' : 'none';
            if (moveGroup) moveGroup.style.display = isInlineImg ? 'inline-flex' : 'none';

            if (isInlineImg) {
                ensureImageBaseline(el);
                updateAlignmentButtons(el);
                updateMoveButtonsState(el);
            }

            const { scale, rotation } = getSelectedTransform();
            scaleInput.value = scale;
            rotInput.value = rotation;

            imageToolbar.style.display = 'flex';
            positionImageToolbar();
        };

        const attachImageListeners = () => {
            contentInput.querySelectorAll('img').forEach(img => {
                ensureImageBaseline(img);
                img.draggable = true;
                img.onclick = (e) => {
                    e.stopPropagation();
                    showImageToolbar(img, null);
                };
                img.ondragstart = (e) => {
                    draggedInlineImg = img;
                    img.classList.add('img-dragging');
                    clearImageSelection();
                    if (e.dataTransfer) {
                        e.dataTransfer.setData('text/lumiere-inline-img', '1');
                        e.dataTransfer.effectAllowed = 'move';
                    }
                };
                img.ondragend = () => {
                    img.classList.remove('img-dragging');
                    draggedInlineImg = null;
                };
            });
        };
        attachImageListeners();

        contentInput.addEventListener('dragover', (e) => {
            if (draggedInlineImg) {
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
            }
        });

        contentInput.addEventListener('drop', (e) => {
            if (!draggedInlineImg) return;
            e.preventDefault();
            e.stopPropagation();
            const img = draggedInlineImg;
            img.classList.remove('img-dragging');
            draggedInlineImg = null;

            const units = getContentUnits().filter(u => !u.nodes.includes(img));
            let placed = false;
            for (const unit of units) {
                const rect = getUnitTopBottom(unit);
                const midY = (rect.top + rect.bottom) / 2;
                if (e.clientY < midY) {
                    contentInput.insertBefore(img, unit.nodes[0]);
                    placed = true;
                    break;
                }
            }
            if (!placed) {
                contentInput.appendChild(img);
            }
            ensureCleanBreakBeforeImage(img);
            ensureTrailingEditableLine();
            attachImageListeners();
            showImageToolbar(img, null);
        });

        contentInput.addEventListener('scroll', () => {
            if (imageToolbar.style.display !== 'none') positionImageToolbar();
        });

        imageToolbar.addEventListener('click', (e) => e.stopPropagation());
        imageToolbar.addEventListener('mousedown', (e) => e.stopPropagation());

        alignBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!selectedImage || selectedStickerObj) return;
                setImageAlignment(selectedImage, btn.getAttribute('data-align'));
            });
        });

        if (btnMoveUp) {
            btnMoveUp.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!selectedImage || selectedStickerObj) return;
                moveImage(selectedImage, -1);
            });
        }
        if (btnMoveDown) {
            btnMoveDown.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!selectedImage || selectedStickerObj) return;
                moveImage(selectedImage, 1);
            });
        }

        contentInput.addEventListener('click', () => {
            clearImageSelection();
            updateFormatButtonStates();
        });

        editorContainer.addEventListener('click', (e) => {
            if (!e.target.closest('#image-manipulation-toolbar') && !e.target.closest('.absolute-sticker') && e.target.tagName !== 'IMG') {
                clearImageSelection();
            }
        });

        // Quick-adjust scale & rotation buttons
        document.getElementById('img-tool-bigger').onclick = (e) => {
            e.stopPropagation();
            if (!selectedImage) return;
            const { scale, rotation } = getSelectedTransform();
            applySelectedTransform(scale + IMG_SCALE_STEP, rotation, true);
        };
        document.getElementById('img-tool-smaller').onclick = (e) => {
            e.stopPropagation();
            if (!selectedImage) return;
            const { scale, rotation } = getSelectedTransform();
            applySelectedTransform(scale - IMG_SCALE_STEP, rotation, true);
        };
        document.getElementById('img-tool-rotate-left').onclick = (e) => {
            e.stopPropagation();
            if (!selectedImage) return;
            const { scale, rotation } = getSelectedTransform();
            let nextRot = rotation - IMG_ROT_STEP;
            if (nextRot < IMG_MIN_ROT) nextRot += 360;
            applySelectedTransform(scale, nextRot, true);
        };
        document.getElementById('img-tool-rotate-right').onclick = (e) => {
            e.stopPropagation();
            if (!selectedImage) return;
            const { scale, rotation } = getSelectedTransform();
            let nextRot = rotation + IMG_ROT_STEP;
            if (nextRot > IMG_MAX_ROT) nextRot -= 360;
            applySelectedTransform(scale, nextRot, true);
        };

        // Direct numeric inputs (live preview + commit validation)
        scaleInput.addEventListener('input', () => {
            if (!selectedImage) return;
            const raw = scaleInput.value.trim();
            if (raw === '' || isNaN(Number(raw))) return;
            const { rotation } = getSelectedTransform();
            applySelectedTransform(Number(raw), rotation, false);
        });
        const commitScaleInput = () => {
            if (!selectedImage) return;
            const raw = scaleInput.value.trim();
            const { scale, rotation } = getSelectedTransform();
            if (raw === '' || isNaN(Number(raw))) {
                scaleInput.value = scale;
                return;
            }
            applySelectedTransform(Number(raw), rotation, true);
        };
        scaleInput.addEventListener('change', commitScaleInput);
        scaleInput.addEventListener('blur', commitScaleInput);
        scaleInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                scaleInput.blur();
            }
        });

        rotInput.addEventListener('input', () => {
            if (!selectedImage) return;
            const raw = rotInput.value.trim();
            if (raw === '' || raw === '-' || isNaN(Number(raw))) return;
            const { scale } = getSelectedTransform();
            applySelectedTransform(scale, Number(raw), false);
        });
        const commitRotInput = () => {
            if (!selectedImage) return;
            const raw = rotInput.value.trim();
            const { scale, rotation } = getSelectedTransform();
            if (raw === '' || raw === '-' || isNaN(Number(raw))) {
                rotInput.value = rotation;
                return;
            }
            applySelectedTransform(scale, Number(raw), true);
        };
        rotInput.addEventListener('change', commitRotInput);
        rotInput.addEventListener('blur', commitRotInput);
        rotInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                rotInput.blur();
            }
        });

        // Reset shortcuts
        btnResetScale.onclick = (e) => {
            e.stopPropagation();
            if (!selectedImage) return;
            const { rotation } = getSelectedTransform();
            applySelectedTransform(100, rotation, true);
        };
        btnResetRot.onclick = (e) => {
            e.stopPropagation();
            if (!selectedImage) return;
            const { scale } = getSelectedTransform();
            applySelectedTransform(scale, 0, true);
        };

        document.getElementById('img-tool-delete').onclick = (e) => {
            e.stopPropagation();
            if (selectedImage) {
                if (selectedStickerObj) {
                    currentStickers = currentStickers.filter(s => s.id !== selectedStickerObj.id);
                    renderStickers();
                } else {
                    selectedImage.remove();
                }
                clearImageSelection();
            }
        };

        document.getElementById('btn-back-notes').addEventListener('click', () => renderView('notes'));
        document.getElementById('btn-save-note').addEventListener('click', () => {
            const title = titleInput.value;
            const selectedNodes = Array.from(contentInput.querySelectorAll('.img-selected'));
            selectedNodes.forEach(node => node.classList.remove('img-selected'));
            const content = contentInput.innerHTML;
            selectedNodes.forEach(node => node.classList.add('img-selected'));
            const now = new Date().toISOString();
            const style = { bgColor: currentBgColor };
            const notePayload = {
                title,
                content,
                categoryId: currentCategoryId,
                style,
                stickers: currentStickers,
                background: currentBg,
                customBg: customBgData,
                bgOpacity: currentOpacity,
                font: currentBodyFont,
                fontSize: currentBodyFontSize,
                titleFont: currentTitleFont,
                titleColor: currentTitleColor,
                textColor: currentTextColor,
                updatedAt: now
            };
            
            if (activeNoteId) {
                const idx = notes.findIndex(n => n.id === activeNoteId);
                notes[idx] = { ...notes[idx], ...notePayload };
            } else {
                const newNote = { id: 'note_'+Date.now(), ...notePayload, createdAt: now };
                notes.unshift(newNote); 
                activeNoteId = newNote.id;
            }
            saveNotes();
            const btn = document.getElementById('btn-save-note');
            btn.innerHTML = `<i data-feather="check"></i> <span>Saved</span>`; feather.replace();
            setTimeout(() => { btn.innerHTML = `<i data-feather="save"></i> <span>Save</span>`; feather.replace(); }, 2000);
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
                <div class="list-card-preview">${previewHTML}</div>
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
