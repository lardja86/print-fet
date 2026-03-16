document.addEventListener('DOMContentLoaded', () => {
    console.log('Print FET script initialized');
    const universalDrop = document.getElementById('universal-drop');
    const universalFile = document.getElementById('universal-file');
    const universalStatus = document.getElementById('universal-status');

    const printButtons = {
        teachers: document.getElementById('print-teachers-btn'),
        classes: document.getElementById('print-classes-btn'),
        rooms: document.getElementById('print-rooms-btn'),
        stats: document.getElementById('print-stats-btn')
    };

    const resetBtn = document.getElementById('reset-data-btn');

    // Universal Drop Zone Handlers
    if (universalDrop) {
        universalDrop.addEventListener('click', (e) => {
            if (e.target.tagName !== 'BUTTON') {
                universalFile.click();
            }
        });

        universalFile.addEventListener('change', (e) => {
            handleFileSelect(e.target.files[0]);
        });

        universalDrop.addEventListener('dragover', (e) => {
            e.preventDefault();
            universalDrop.classList.add('active');
        });

        universalDrop.addEventListener('dragleave', () => {
            universalDrop.classList.remove('active');
        });

        universalDrop.addEventListener('drop', (e) => {
            e.preventDefault();
            universalDrop.classList.remove('active');
            handleFileSelect(e.dataTransfer.files[0]);
        });
    }

    // Name cleaning helper
    function cleanName(name) {
        if (!name) return '';
        // Broader regex to catch multiple variations of subgroups
        return name
            .replace(/\s*\(?مجموعة فرعية تلقائية\)?\s*/g, ' ')
            .replace(/\s*\(?مجموعة فرعية\)?\s*/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    const data = {
        timetables: {
            teachers: [],
            classes: [],
            rooms: []
        }
    };

    function handleFileSelect(file) {
        if (!file) return;

        const isXML = file.name.toLowerCase().endsWith('.xml');

        if (!isXML) {
            alert('يرجى اختيار ملف FET بصيغة XML حصراً لضمان دقة البيانات');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const content = e.target.result;
            const parser = new DOMParser();
            const doc = parser.parseFromString(content, 'text/xml');

            // Clear existing data for fresh import
            data.timetables.teachers = [];
            data.timetables.classes = [];
            data.timetables.rooms = [];

            parseData('universal', doc);

            // Update UI based on what data was actually found
            let foundAny = false;
            Object.keys(data.timetables).forEach(key => {
                const results = data.timetables[key];
                if (results && results.length > 0) {
                    foundAny = true;
                    if (printButtons[key]) printButtons[key].disabled = false;
                }
            });

            if (foundAny) {
                if (printButtons.stats) printButtons.stats.disabled = false;
                universalStatus.textContent = `✅ تم استيراد البيانات بنجاح من: ${file.name}`;
                universalStatus.classList.add('success');
            } else {
                universalStatus.textContent = `❌ لم يتم العثور على جداول صالحة في: ${file.name}`;
                universalStatus.classList.remove('success');
            }
        };
        reader.readAsText(file);
    }

    function parseData(type, xmlDoc) {
        // Helper: Get table even if it's the root element
        const getTable = (tag) => {
            const list = xmlDoc.getElementsByTagName(tag);
            if (list.length > 0) return list[0];
            if (xmlDoc.documentElement && xmlDoc.documentElement.tagName === tag) return xmlDoc.documentElement;
            return null;
        };

        const teachersTable = getTable('Teachers_Timetable');
        const studentsTable = getTable('Students_Timetable');
        const roomsTable = getTable('Rooms_Timetable');
        const activitiesTable = getTable('Activities_Timetable');

        // 1. Parse Students_Timetable (Multiple levels: Year, Group, Subgroup)
        if (studentsTable) {
            console.log("Parsing Students_Timetable...");
            const containers = Array.from(studentsTable.querySelectorAll('Year, Group, Subgroup'));

            containers.forEach(gNode => {
                const gName = gNode.getAttribute('name');
                if (!gName) return;

                const days = Array.from(gNode.children).filter(c => c.tagName === 'Day');
                const entries = [];
                days.forEach(dNode => {
                    const dName = dNode.getAttribute('name');
                    const hours = Array.from(dNode.getElementsByTagName('Hour'));
                    hours.forEach(hNode => {
                        const hName = hNode.getAttribute('name');
                        const activityNode = hNode.getElementsByTagName('Activity')[0];
                        if (activityNode) {
                            const actId = activityNode.getAttribute('id');
                            const teachers = Array.from(hNode.getElementsByTagName('Teacher')).map(t => t.getAttribute('name')).filter(n => n).join(' + ');
                            const subject = hNode.getElementsByTagName('Subject')[0]?.getAttribute('name') || '';
                            const room = hNode.getElementsByTagName('Room')[0]?.getAttribute('name') || '';

                            entries.push({
                                id: actId, day: dName, hour: hName,
                                group: cleanName(gName), teacher: cleanName(teachers), subject, room: cleanName(room)
                            });
                        }
                    });
                });
                if (entries.length > 0) {
                    data.timetables.classes = smartMerge(data.timetables.classes, entries);
                    data.timetables.teachers = smartMerge(data.timetables.teachers, entries);
                    data.timetables.rooms = smartMerge(data.timetables.rooms, entries);
                }
            });
        }

        // 2. Parse Teachers_Timetable
        if (teachersTable) {
            console.log("Parsing Teachers_Timetable...");
            const teachers = Array.from(teachersTable.getElementsByTagName('Teacher'));
            teachers.forEach(tNode => {
                const tName = tNode.getAttribute('name');
                const days = Array.from(tNode.children).filter(c => c.tagName === 'Day');
                const entries = [];
                days.forEach(dNode => {
                    const dName = dNode.getAttribute('name');
                    const hours = Array.from(dNode.getElementsByTagName('Hour'));
                    hours.forEach(hNode => {
                        const hName = hNode.getAttribute('name');
                        const activityNode = hNode.getElementsByTagName('Activity')[0];
                        if (activityNode) {
                            const subject = hNode.getElementsByTagName('Subject')[0]?.getAttribute('name') || '';
                            const students = Array.from(hNode.getElementsByTagName('Students')).map(s => s.getAttribute('name')).filter(n => n).join(' + ');
                            const room = hNode.getElementsByTagName('Room')[0]?.getAttribute('name') || '';

                            entries.push({
                                id: activityNode.getAttribute('id'), day: dName, hour: hName,
                                teacher: cleanName(tName), subject, group: cleanName(students), room: cleanName(room)
                            });
                        }
                    });
                });
                if (entries.length > 0) {
                    data.timetables.teachers = smartMerge(data.timetables.teachers, entries);
                    data.timetables.classes = smartMerge(data.timetables.classes, entries);
                }
            });
        }

        // 3. Parse Activities_Timetable (Fallback)
        if (activitiesTable) {
            console.log("Parsing Activities_Timetable...");
            const activities = Array.from(activitiesTable.getElementsByTagName('Activity'));
            const entries = [];
            activities.forEach(node => {
                const id = node.getAttribute('id') || node.getElementsByTagName('Id')[0]?.textContent;
                const dNode = node.getElementsByTagName('Day')[0];
                const hNode = node.getElementsByTagName('Hour')[0];
                const day = node.getAttribute('day') || dNode?.textContent || dNode?.getAttribute('name');
                const hour = node.getAttribute('hour') || hNode?.textContent || hNode?.getAttribute('name');

                if (!id || !day || !hour) return;

                const subject = node.getElementsByTagName('Subject')[0]?.getAttribute('name') || node.getElementsByTagName('Subject')[0]?.textContent || '';
                const teacher = Array.from(node.getElementsByTagName('Teacher')).map(t => t.getAttribute('name') || t.textContent).filter(v => v).join(' + ');
                const group = Array.from(node.getElementsByTagName('Students')).map(s => s.getAttribute('name') || s.textContent).filter(v => v).join(' + ');
                const room = node.getElementsByTagName('Room')[0]?.getAttribute('name') || node.getElementsByTagName('Room')[0]?.textContent || '';

                entries.push({
                    id, day, hour, teacher: cleanName(teacher), group: cleanName(group), subject, room: cleanName(room)
                });
            });

            if (entries.length > 0) {
                data.timetables.teachers = smartMerge(data.timetables.teachers, entries);
                data.timetables.classes = smartMerge(data.timetables.classes, entries);
                data.timetables.rooms = smartMerge(data.timetables.rooms, entries);
            }
        }
    }

    // Deduplicate and merge entries efficiently
    function smartMerge(existing, incoming) {
        const map = new Map();
        // Key should be unique per slot and content to avoid duplicates
        existing.forEach(e => map.set(`${e.day}_${e.hour}_${e.teacher}_${e.group}_${e.subject}`, e));

        incoming.forEach(e => {
            // Aggressive splitting for merged names (e.g., "A + B")
            let teachers = (e.teacher || '').split(/[،,+\/&]/).map(t => cleanName(t)).filter(t => t);
            let groups = (e.group || '').split(/[،,+\/&]/).map(g => cleanName(g)).filter(g => g);

            // Deduplicate lists themselves (fixes "Group + Group" issue)
            teachers = [...new Set(teachers)];
            groups = [...new Set(groups)];

            const tList = teachers.length > 0 ? teachers : [''];
            const gList = groups.length > 0 ? groups : [''];

            tList.forEach(t => {
                gList.forEach(g => {
                    const entry = { ...e, teacher: t, group: g, subject: e.subject?.trim() || '' };
                    const key = `${entry.day}_${entry.hour}_${entry.teacher}_${entry.group}_${entry.subject}`;
                    if (!map.has(key)) {
                        map.set(key, entry);
                    }
                });
            });
        });
        return Array.from(map.values());
    }

    // Event Listeners for individual print buttons
    printButtons.teachers.addEventListener('click', (e) => {
        e.stopPropagation();
        generateReport('teacher');
    });
    printButtons.classes.addEventListener('click', (e) => {
        e.stopPropagation();
        generateReport('group');
    });
    printButtons.rooms.addEventListener('click', (e) => {
        e.stopPropagation();
        generateReport('room');
    });

    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (confirm('هل أنت متأكد من رغبتك في تفريغ كافة البيانات الحالية؟')) {
                data.timetables.teachers = [];
                data.timetables.classes = [];
                data.timetables.rooms = [];

                Object.values(printButtons).forEach(btn => { if (btn) btn.disabled = true; });

                universalStatus.textContent = '🧹 تم تفريغ البيانات بنجاح. يرجى رفع ملف جديد.';
                universalStatus.classList.remove('success');
                universalFile.value = '';
            }
        });
    }

    if (printButtons.stats) {
        printButtons.stats.addEventListener('click', (e) => {
            e.stopPropagation();
            generateStatsReport();
        });
    }

    function getInstitution() {
        return {
            province: document.getElementById('institution-province').value || '...',
            municipality: document.getElementById('institution-municipality').value || '...',
            name: document.getElementById('institution-name').value || 'المؤسسة التعليمية',
            year: document.getElementById('academic-year').value || '2025/2026',
            director: document.getElementById('director-name').value || '...'
        };
    }

    function generateReport(groupBy) {
        const inst = getInstitution();
        const groups = {};

        // Merge all available timetables
        // Flatten and deduplicate by unique activity pointer (actId + day + hour + group + teacher)
        let allTimetable = Object.values(data.timetables).flat();
        const dedupMap = new Map();
        allTimetable.forEach(item => {
            const key = `${item.id}-${item.day}-${item.hour}-${item.group}-${item.teacher}`;
            if (!dedupMap.has(key)) dedupMap.set(key, item);
        });
        allTimetable = Array.from(dedupMap.values());

        allTimetable.forEach(slot => {
            const val = slot[groupBy];
            if (val) {
                if (!groups[val]) groups[val] = [];
                groups[val].push(slot);
            }
        });

        if (Object.keys(groups).length === 0) {
            alert('لا توجد بيانات كافية لإنشاء هذا الجدول.');
            return;
        }

        const printWindow = window.open('', '_blank');
        let htmlContent = `
            <html>
            <head>
                <title>Print FET - ${inst.name}</title>
                <style>
                    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700&display=swap');
                    body { background: white; padding: 0; font-family: 'Cairo', sans-serif; direction: rtl; }
                    .page { page-break-after: always; padding: 30px; padding-bottom: 150px; min-height: 297mm; position: relative; border-bottom: 1px dashed #ccc; box-sizing: border-box; }
                    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 0.85rem; table-layout: fixed; }
                    th, td { border: 1px solid #000; padding: 5px; text-align: center; overflow: hidden; word-wrap: break-word; }
                    th { background: #f2f2f2; height: 35px; width: 16.66%; }
                    td { height: 50px; }
                    .header-official { text-align: center; margin-bottom: 15px; line-height: 1.4; }
                    .header-official .republic { font-size: 1.2rem; font-weight: bold; }
                    .header-official .ministry { font-size: 1rem; font-weight: bold; }
                    .header-official .directorate { font-size: 1rem; font-weight: bold; }
                    .header-sub { display: flex; justify-content: space-between; font-weight: bold; font-size: 0.9rem; border-bottom: 1px solid #000; padding-bottom: 5px; margin-bottom: 10px; }
                    .title { text-align: center; font-size: 1.2rem; font-weight: bold; margin: 10px 0; border: 2px solid #000; padding: 5px; display: inline-block; width: 100%; box-sizing: border-box; background: #eee; }
                    .footer-official { position: absolute; bottom: 50px; left: 50px; text-align: left; font-size: 0.9rem; line-height: 1.6; }
                    .assignment-section { margin-top: 40px; page-break-inside: avoid; }
                    .assignment-table { width: 100%; margin: 5px auto; table-layout: auto; }
                    .assignment-table th, .assignment-table td { height: auto; width: auto; padding: 3px; font-size: 0.8rem; }
                    @media print { .page { border: none; padding: 15px; } .title { -webkit-print-color-adjust: exact; } }
                </style>
            </head>
            <body>
        `;

        const reportTitlePrefix = groupBy === 'teacher' ? 'الأستاذ' : (groupBy === 'group' ? 'القسم' : 'الحجرة');
        const today = new Date().toLocaleDateString('ar-DZ', { year: 'numeric', month: 'long', day: 'numeric' });

        Object.keys(groups).sort().forEach(targetName => {
            // Skip names that look like groups in the Teacher report (e.g., starting with a digit)
            if (groupBy === 'teacher' && /^\d/.test(targetName)) return;

            const items = groups[targetName];
            const assignment = {};

            // Calculate assignment hours: Use a Set of unique day-hour slots per subject to get true weekly hours
            items.forEach(a => {
                const s = a.subject.trim();
                if (!assignment[s]) assignment[s] = { subject: s, teachers: new Set(), slots: new Set() };
                // Filter: Only add as teacher if it doesn't look like a group name (starts with digit)
                if (a.teacher && !/^\d/.test(a.teacher)) {
                    assignment[s].teachers.add(a.teacher);
                }
                assignment[s].slots.add(`${a.day}-${a.hour}`);
            });

            htmlContent += `
                <div class="page">
                    <div class="header-official">
                        <div class="republic">الجمهورية الجزائرية الديمقراطية الشعبية</div>
                        <div class="ministry">وزارة التربية الوطنية</div>
                        <div class="directorate">مديرية التربية لولاية ${inst.province}</div>
                    </div>
                    
                    <div class="header-sub">
                        <div class="right">المؤسسة: ${inst.name} - ${inst.municipality}</div>
                        <div class="left">السنة الدراسية: ${inst.year}</div>
                    </div>

                    <div class="title">جدول توقيت ${reportTitlePrefix}: ${targetName}</div>
                    
                    <table>
                        <thead>
                            <tr>
                                <th style="width: 16.66%;">الساعة / اليوم</th>
                                <th>الأحد</th><th>الإثنين</th><th>الثلاثاء</th><th>الأربعاء</th><th>الخميس</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

            const hourLabels = [
                { id: '1', label: '08:00 - 09:00', suffix: ' ص' },
                { id: '2', label: '09:00 - 10:00', suffix: ' ص' },
                { id: '3', label: '10:00 - 11:00', suffix: ' ص' },
                { id: '4', label: '11:00 - 12:00', suffix: ' ص' },
                { id: '1', label: '13:00 - 14:00', suffix: ' م' },
                { id: '2', label: '14:00 - 15:00', suffix: ' م' },
                { id: '3', label: '15:00 - 16:00', suffix: ' م' },
                { id: '4', label: '16:00 - 17:00', suffix: ' م' }
            ];

            const daysToRender = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];

            const daysCount = daysToRender.length;
            const hoursCount = hourLabels.length;
            const renderGrid = Array.from({ length: hoursCount }, () => Array.from({ length: daysCount }, () => ({ content: '', rowspan: 1, handled: false })));

            hourLabels.forEach((hInfo, hIdx) => {
                daysToRender.forEach((day, dIdx) => {
                    const matches = items.filter(a => a.day.includes(day) && a.day.includes(hInfo.suffix) && a.hour.includes(hInfo.id));
                    if (matches.length > 0) {
                        const uniqueSubjects = [...new Set(matches.map(m => m.subject))].join(' / ');
                        const separator = (groupBy === 'group') ? '، / ' : '<br>';
                        const uniqueParticipants = [...new Set(matches.map(m => groupBy === 'teacher' ? m.group : (groupBy === 'group' ? m.teacher : `${m.teacher} - ${m.group}`)))].join(separator);
                        const uniqueRooms = [...new Set(matches.filter(m => m.room).map(m => m.room))].join(' / ');

                        if (groupBy === 'group') {
                            renderGrid[hIdx][dIdx].content = `<div style="font-weight: bold;">${uniqueSubjects}</div><small>${uniqueParticipants}</small>`;
                        } else {
                            renderGrid[hIdx][dIdx].content = `<div style="font-weight: bold;">${uniqueParticipants}</div><small>${uniqueSubjects}</small>`;
                            if (uniqueRooms && groupBy !== 'room') renderGrid[hIdx][dIdx].content += `<br><small>(${uniqueRooms})</small>`;
                        }
                    }
                });
            });

            // Calculate Rowspans (Vertical Merging)
            for (let d = 0; d < daysCount; d++) {
                for (let h = 0; h < hoursCount; h++) {
                    const cell = renderGrid[h][d];
                    if (cell.handled || !cell.content) continue;

                    let span = 1;
                    for (let nextH = h + 1; nextH < hoursCount; nextH++) {
                        if (renderGrid[nextH][d].content === cell.content && !renderGrid[nextH][d].handled) {
                            span++;
                            renderGrid[nextH][d].handled = true;
                        } else {
                            break;
                        }
                    }
                    cell.rowspan = span;
                }
            }

            // Render Rows
            hourLabels.forEach((hInfo, hIdx) => {
                htmlContent += `<tr><td style="font-weight: bold; background: #f9f9f9; font-size: 0.7rem;">${hInfo.label}</td>`;
                for (let dIdx = 0; dIdx < daysCount; dIdx++) {
                    const cell = renderGrid[hIdx][dIdx];
                    if (cell.handled) continue;
                    const rs = cell.rowspan > 1 ? ` rowspan="${cell.rowspan}"` : '';
                    htmlContent += `<td${rs} style="font-size: 0.7rem;">${cell.content}</td>`;
                }
                htmlContent += `</tr>`;

                // Add a small gap after the 4th morning period (hIdx 3)
                if (hIdx === 3) {
                    htmlContent += `<tr><td colspan="${daysCount + 1}" style="background: #fafafa; height: 12px; font-weight: bold; font-size: 0.65rem; color: #888;">فترة استراحة</td></tr>`;
                }
            });

            htmlContent += `
                        </tbody>
                    </table>

                    <div class="assignment-section">
                        <div style="text-align: center; font-weight: bold; text-decoration: underline; margin-bottom: 5px;">جدول الإسناد التربوي</div>
                        <table class="assignment-table">
                            <tbody>
            `;

            if (groupBy === 'teacher') {
                // Horizontal layout for Teacher assignments (Groups | Hours)
                const teacherGroups = {};
                items.forEach(a => {
                    const g = a.group;
                    if (!teacherGroups[g]) teacherGroups[g] = new Set();
                    teacherGroups[g].add(`${a.day}-${a.hour}`);
                });

                const sortedGroups = Object.keys(teacherGroups).sort();

                // Row 1: Groups
                htmlContent += `<tr><th style="background:#f2f2f2; width: 120px;">القسم المسند</th>`;
                let totalTeacherHours = 0;
                sortedGroups.forEach(gName => {
                    htmlContent += `<td style="font-weight:bold;">${gName}</td>`;
                    totalTeacherHours += teacherGroups[gName].size;
                });
                htmlContent += `<td style="background:#eee; font-weight:bold; width:80px;">المجموع</td></tr>`;

                // Row 2: Hours
                htmlContent += `<tr><th style="background:#f2f2f2;">الحجم الساعي</th>`;
                sortedGroups.forEach(gName => {
                    htmlContent += `<td>${teacherGroups[gName].size} سا</td>`;
                });
                htmlContent += `<td style="background:#eee; font-weight:bold;">${totalTeacherHours} سا</td></tr>`;

            } else {
                // Horizontal layout for Class/Room assignments (Subjects | Teachers | Hours)
                const sortedSubjects = Object.keys(assignment).sort();
                let totalClassHours = 0;

                // Row 1: Subjects
                htmlContent += `<tr><th style="background:#f2f2f2; width: 100px;">المادة</th>`;
                sortedSubjects.forEach(s => {
                    htmlContent += `<td style="font-weight:bold; font-size:0.75rem;">${s}</td>`;
                    totalClassHours += assignment[s].slots.size;
                });
                htmlContent += `<td style="background:#eee; font-weight:bold; width:60px;">المجموع</td></tr>`;

                // Row 2: Teachers
                htmlContent += `<tr><th style="background:#f2f2f2;">الأستاذ</th>`;
                sortedSubjects.forEach(s => {
                    const teachers = Array.from(assignment[s].teachers).filter(t => t && t !== '---').join(' + ');
                    htmlContent += `<td style="font-size: 0.7rem;">${teachers || '---'}</td>`;
                });
                htmlContent += `<td style="background:#eee;">-</td></tr>`;

                // Row 3: Hours
                htmlContent += `<tr><th style="background:#f2f2f2;">الحجم الساعي</th>`;
                sortedSubjects.forEach(s => {
                    htmlContent += `<td style="font-size: 0.75rem;">${assignment[s].slots.size} سا</td>`;
                });
                htmlContent += `<td style="background:#eee; font-weight:bold; font-size: 0.75rem;">${totalClassHours} سا</td></tr>`;
            }

            htmlContent += `
                            </tbody>
                        </table>
                    </div>
                    
                    <div class="footer-official">
                        حرر بـ: ${inst.municipality} في: ${today}<br>
                        إمضاء مدير المؤسسة<br>
                        <br>
                        <br>
                        <div style="font-weight: bold; text-align: center; min-width: 150px;">${inst.director}</div>
                    </div>
                </div>
            `;
        });

        htmlContent += `</body></html>`;
        printWindow.document.write(htmlContent);
        printWindow.document.close();
    }
    function generateStatsReport() {
        const inst = getInstitution();
        const teachersData = {};

        // Aggregate data from teachers' timetables
        data.timetables.teachers.forEach(slot => {
            const t = slot.teacher;
            if (!t) return;
            if (!teachersData[t]) {
                teachersData[t] = {
                    name: t,
                    subject: slot.subject || '---',
                    groupHours: {}
                };
            }

            // Smart Subject Detection: favor names without '/' (theoretical vs practical)
            const currentSub = teachersData[t].subject;
            const newSub = slot.subject || '';
            if (currentSub.includes('/') && !newSub.includes('/') && newSub) {
                teachersData[t].subject = newSub;
            } else if (currentSub === '---' && newSub) {
                teachersData[t].subject = newSub;
            }

            if (slot.group) {
                if (!teachersData[t].groupHours[slot.group]) {
                    teachersData[t].groupHours[slot.group] = new Set();
                }
                teachersData[t].groupHours[slot.group].add(`${slot.day}-${slot.hour}`);
            }
        });

        const sortedTeachers = Object.keys(teachersData).sort((a, b) => {
            const subA = teachersData[a].subject;
            const subB = teachersData[b].subject;
            if (subA < subB) return -1;
            if (subA > subB) return 1;
            return a.localeCompare(b);
        });

        if (sortedTeachers.length === 0) {
            alert('لا توجد بيانات أساتذة كافية لإنشاء التقرير.');
            return;
        }

        // Calculate max groups assigned to any teacher to normalize grid width
        let maxGroups = 0;
        sortedTeachers.forEach(t => {
            const count = Object.keys(teachersData[t].groupHours).length;
            if (count > maxGroups) maxGroups = count;
        });

        const printWindow = window.open('', '_blank');
        let htmlContent = `
            <html>
            <head>
                <title>إحصائيات الإسناد التربوي - ${inst.name}</title>
                <style>
                    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700&display=swap');
                    body { background: white; padding: 20px; font-family: 'Cairo', sans-serif; direction: rtl; }
                    .header-official { text-align: center; margin-bottom: 20px; line-height: 1.4; }
                    .title { text-align: center; font-size: 1.4rem; font-weight: bold; margin: 20px 0; border: 2px solid #000; padding: 10px; background: #eee; }
                    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                    th, td { border: 1px solid #000; text-align: center; vertical-align: middle; }
                    th { background: #f2f2f2; padding: 10px; font-size: 0.9rem; }
                    .stats-container { display: flex; width: 100%; height: 100%; align-items: stretch; }
                    .stats-col { flex: 1; display: flex; flex-direction: column; border-left: 1px solid #000; min-width: 45px; }
                    .stats-col:last-child { border-left: none; }
                    .stats-top { padding: 8px 2px; font-weight: bold; border-bottom: 1px solid #000; background: #fafafa; flex: 1; display: flex; align-items: center; justify-content: center; font-size: 0.75rem; }
                    .stats-bottom { padding: 5px 2px; font-size: 0.8rem; background: #fff; }
                    .summary-col { background: #eee !important; border-right: 2px solid #000 !important; }
                    @media print { .title, .stats-top, .summary-col { -webkit-print-color-adjust: exact; } }
                </style>
            </head>
            <body>
                <div class="header-official">
                    <div style="font-weight: bold; font-size: 1.1rem;">الجمهورية الجزائرية الديمقراطية الشعبية</div>
                    <div style="font-weight: bold;">وزارة التربية الوطنية</div>
                    <div style="font-weight: bold;">مديرية التربية لولاية ${inst.province}</div>
                </div>

                <div style="display: flex; justify-content: space-between; margin: 20px 0; font-weight: bold; font-size: 1rem;">
                    <div>المؤسسة: ${inst.name} - ${inst.municipality}</div>
                    <div>السنة الدراسية: ${inst.year}</div>
                </div>

                <div class="title">جدول الإحصائيات العام للإسناد التربوي</div>

                <table>
                    <thead>
                        <tr>
                            <th style="width: 1%; white-space: nowrap;">الأستاذ</th>
                            <th style="width: 1%; white-space: nowrap;">المادة</th>
                            <th>تفاصيل الإسناد (الأقسام / الحجم الساعي)</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        sortedTeachers.forEach(tName => {
            const d = teachersData[tName];
            const groups = Object.keys(d.groupHours).sort();
            const totalGroups = groups.length;
            const totalHours = Object.values(d.groupHours).reduce((sum, set) => sum + set.size, 0);

            let segmentsHtml = `<div class="stats-container">`;

            // Render columns based on maxGroups to ensure alignment
            for (let i = 0; i < maxGroups; i++) {
                const g = groups[i];
                if (g) {
                    const hours = d.groupHours[g].size;
                    segmentsHtml += `
                        <div class="stats-col">
                            <div class="stats-top">${g}</div>
                            <div class="stats-bottom">${hours} سا</div>
                        </div>
                    `;
                } else {
                    segmentsHtml += `
                        <div class="stats-col">
                            <div class="stats-top">&nbsp;</div>
                            <div class="stats-bottom">&nbsp;</div>
                        </div>
                    `;
                }
            }

            // Add the summary column at the end
            segmentsHtml += `
                <div class="stats-col summary-col" style="background: #e0e0e0; min-width: 70px;">
                    <div class="stats-top" style="background: #d0d0d0; color: #000;">${totalGroups} أقسام</div>
                    <div class="stats-bottom" style="font-weight: bold;">${totalHours} سا</div>
                </div>
            `;
            segmentsHtml += `</div>`;

            htmlContent += `
                <tr>
                    <td style="font-weight: bold; padding: 8px 15px; font-size: 0.9rem; white-space: nowrap;">${tName}</td>
                    <td style="padding: 8px 10px; font-size: 0.85rem; white-space: nowrap;">${d.subject}</td>
                    <td style="padding: 0;">${segmentsHtml}</td>
                </tr>
            `;
        });

        htmlContent += `
                    </tbody>
                </table>
                <div style="margin-top: 40px; display: flex; justify-content: space-between; padding: 0 50px;">
                    <div>حرر بـ ${inst.municipality}، في: ${new Date().toLocaleDateString('ar-DZ')}</div>
                    <div style="text-align: center;">إمضاء المدير<br><br><b>${inst.director}</b></div>
                </div>
            </body>
            </html>
        `;
        printWindow.document.write(htmlContent);
        printWindow.document.close();
    }

    // Modal Logic
    const modalOverlay = document.getElementById('modal-overlay');
    const howToUseModal = document.getElementById('how-to-use-modal');
    const designerModal = document.getElementById('designer-modal');
    const howToUseBtn = document.getElementById('how-to-use-btn');
    const designerBtn = document.getElementById('designer-btn');

    function openModal(modal) {
        if (!modalOverlay || !modal) return;
        modalOverlay.classList.add('visible');
        howToUseModal.style.display = 'none';
        designerModal.style.display = 'none';
        modal.style.display = 'block';
    }

    function closeModal() {
        if (modalOverlay) modalOverlay.classList.remove('visible');
    }

    if (howToUseBtn) howToUseBtn.addEventListener('click', () => openModal(howToUseModal));
    if (designerBtn) designerBtn.addEventListener('click', () => openModal(designerModal));

    document.querySelectorAll('.close-modal, .close-modal-btn').forEach(btn => {
        btn.addEventListener('click', closeModal);
    });

    if (modalOverlay) {
        modalOverlay.addEventListener('click', (e) => {
            if (e.target === modalOverlay) closeModal();
        });
    }

    // Auto-open How to Use on first run
    if (!localStorage.getItem('print-fet-visited')) {
        setTimeout(() => openModal(howToUseModal), 500);
        localStorage.setItem('print-fet-visited', 'true');
    }

});
