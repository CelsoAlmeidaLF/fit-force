// @ts-nocheck
import { escapeHtml } from '../../domain/utils/HtmlSanitizer.js';
import { Icons } from '../components/Icons.js';
const fmtBRL = centavos => (Number(centavos || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
/**
 * Controller da Aba Gestão (Modo Academia / Personal / Treinador)
 * Sub-abas: Alunos (CRUD + Vínculo Fichas), Calendário (Acompanhamento), Caixa (Pagamentos e Fechamento).
 */
export class ProManagementViewController {
    constructor(managementService, fichaService, bottomSheet, toast) {
        this._svc = managementService;
        this._fichas = fichaService;
        this._sheet = bottomSheet;
        this._toast = toast;
        this._subtab = 'alunos';
        this._query = '';
        const now = new Date();
        this._calMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        this._selectedDay = now.toISOString().slice(0, 10);
        this._cashMonth = this._calMonth;
    }
    init() {
        this.syncNavVisibility();
        const mobBtn = document.querySelector('#navGestaoMob');
        if (mobBtn) {
            mobBtn.addEventListener('click', e => {
                e.preventDefault();
                e.stopImmediatePropagation();
                this._openMobileProMenu();
            }, true);
        }
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
            const mq = window.matchMedia('(min-width: 1024px)');
            const onChange = () => this.syncNavVisibility();
            if (typeof mq.addEventListener === 'function')
                mq.addEventListener('change', onChange);
        }
    }
    _openMobileProMenu() {
        this._sheet.open(`
      <h3 style="margin-top:0">Gestão Profissional</h3>
      <div class="glass list" id="mobProMenu">
        <button type="button" class="row" data-mob-pro="alunos"><div class="t"><b>Alunos</b><small>Cadastro, edição, exclusão e fichas</small></div>${Icons.get('chevron-right', 18)}</button>
        <button type="button" class="row" data-mob-pro="calendario"><div class="t"><b>Calendário</b><small>Agenda e acompanhamento dos alunos</small></div>${Icons.get('chevron-right', 18)}</button>
        <button type="button" class="row" data-mob-pro="caixa"><div class="t"><b>Caixa &amp; Pagamentos</b><small>Mensalidades, despesas e fechamento</small></div>${Icons.get('chevron-right', 18)}</button>
      </div>
    `);
        const list = document.querySelector('#mobProMenu');
        if (list) {
            list.addEventListener('click', e => {
                const b = e.target.closest('[data-mob-pro]');
                if (!b)
                    return;
                this._sheet.close();
                window.location.hash = `gestao/${b.dataset.mobPro}`;
            });
        }
    }
    setSubtab(sub) {
        if (['alunos', 'calendario', 'caixa'].includes(sub)) {
            this._subtab = sub;
        }
    }
    syncNavVisibility() {
        const prof = this._svc.getProfile();
        const isPro = prof.role === 'profissional';
        const isDesk = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1024px)').matches;
        const st = this._svc._storage.loadState();
        const showMuscles = st.showMusclesView !== false;
        document.querySelectorAll('nav a.nav-pro-desk').forEach(el => {
            el.hidden = !(isPro && isDesk);
        });
        const mobEl = document.querySelector('#navGestaoMob');
        if (mobEl)
            mobEl.hidden = !(isPro && !isDesk);
        const navMus = document.querySelector('nav a[data-v="musculos"]');
        if (navMus)
            navMus.hidden = !showMuscles;
        const visibleCount = Array.from(document.querySelectorAll('nav a[data-v]')).filter(a => !a.hidden).length || 3;
        const bar = document.querySelector('nav .bar');
        if (bar)
            bar.style.gridTemplateColumns = `repeat(${visibleCount}, minmax(0, 1fr))`;
        const sub = document.querySelector('header.top .who small');
        if (sub)
            sub.textContent = isPro ? `Modo ${prof.professionalType} · Gestão de Alunos` : 'Musculação inteligente';
    }
    render() {
        const root = document.querySelector('#proContent');
        if (!root)
            return;
        const prof = this._svc.getProfile();
        if (prof.role !== 'profissional') {
            root.innerHTML = `<div class="glass pad"><p style="margin:0;color:var(--soft)">Ative o perfil <b>Academia / Personal / Treinador</b> em Configurações para acessar Alunos, Calendário e Caixa.</p></div>`;
            return;
        }
        const titles = { alunos: 'Alunos', calendario: 'Calendário', caixa: 'Caixa & Pagamentos' };
        const h2 = document.querySelector('#v-gestao > h2');
        if (h2)
            h2.textContent = titles[this._subtab] || 'Gestão Profissional';
        document.querySelectorAll('nav a[data-pro-sub]').forEach(a => {
            a.classList.toggle('on', a.dataset.proSub === this._subtab);
        });
        root.innerHTML = '<div id="proBody"></div>';
        const body = root.querySelector('#proBody');
        if (this._subtab === 'alunos')
            this._renderStudents(body);
        else if (this._subtab === 'calendario')
            this._renderCalendar(body);
        else
            this._renderCash(body);
    }
    // ---- 1. ALUNOS ----
    _renderStudents(body) {
        const all = this._svc.listStudents();
        const fichas = this._fichas.list();
        const fichaMap = new Map(fichas.map(f => [f.id, f.nome]));
        const ativos = all.filter(s => s.status === 'ativo');
        const receitaPrevista = ativos.reduce((acc, s) => acc + (s.mensalidadeCentavos || 0), 0);
        const q = this._query.trim().toLowerCase();
        const filtered = q ? all.filter(s => s.nome.toLowerCase().includes(q) || (s.objetivo || '').toLowerCase().includes(q)) : all;
        body.innerHTML = `
      <div class="glass sumbar" style="margin-bottom:18px">
        <div><small>Alunos ativos</small><b class="num">${ativos.length}</b></div>
        <div><small>Total cadastrados</small><b class="num">${all.length}</b></div>
        <div><small>Mensalidades/mês</small><b class="num">${fmtBRL(receitaPrevista)}</b></div>
      </div>
      <div style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:16px">
        <div class="pk" style="flex:1;min-width:220px;margin:0">${Icons.get('search', 18)}<input class="pkq" id="stuSearch" type="search" placeholder="Buscar aluno por nome ou objetivo" value="${escapeHtml(this._query)}" style="padding-left:40px"></div>
        <button type="button" class="btn pri" id="btnNewStudent">+ Novo aluno</button>
      </div>
      <div class="glass list" id="stuList">
        ${filtered.length === 0
            ? '<div class="empty">Nenhum aluno cadastrado. Clique em <b>+ Novo aluno</b> para começar.</div>'
            : filtered
                .map(s => {
                const fNames = (s.fichaIds || []).map(id => fichaMap.get(id)).filter(Boolean);
                const sub = [
                    s.objetivo || 'Sem objetivo',
                    fmtBRL(s.mensalidadeCentavos) + '/mês',
                    fNames.length ? `Fichas: ${fNames.join(', ')}` : 'Sem ficha vinculada'
                ].join(' · ');
                return `
                    <div class="row" style="justify-content:space-between;gap:12px">
                      <div class="t">
                        <b>${escapeHtml(s.nome)} <span class="tag-mini">${s.status === 'ativo' ? 'Ativo' : 'Inativo'}</span></b>
                        <small>${escapeHtml(sub)}</small>
                      </div>
                      <div style="display:flex;gap:6px;align-items:center">
                        <button type="button" class="btn sec sm" data-stu-pay="${escapeHtml(s.id)}">Receber</button>
                        <button type="button" class="ib-xs" data-stu-edit="${escapeHtml(s.id)}" aria-label="Editar">${Icons.get('pencil', 16)}</button>
                        <button type="button" class="ib-xs dng" data-stu-del="${escapeHtml(s.id)}" aria-label="Excluir">${Icons.get('trash-2', 16)}</button>
                      </div>
                    </div>`;
            })
                .join('')}
      </div>
    `;
        const search = body.querySelector('#stuSearch');
        if (search)
            search.oninput = () => { this._query = search.value; this._renderStudents(body); };
        body.querySelector('#btnNewStudent').onclick = () => this._openStudentModal(null);
        body.querySelector('#stuList').addEventListener('click', e => {
            const edit = e.target.closest('[data-stu-edit]');
            if (edit) {
                const stu = all.find(s => s.id === edit.dataset.stuEdit);
                if (stu)
                    this._openStudentModal(stu);
                return;
            }
            const del = e.target.closest('[data-stu-del]');
            if (del) {
                this._svc.deleteStudent(del.dataset.stuDel);
                this._toast.show('Aluno excluído.');
                this.render();
                return;
            }
            const pay = e.target.closest('[data-stu-pay]');
            if (pay) {
                const stu = all.find(s => s.id === pay.dataset.stuPay);
                if (stu)
                    this._openCashModal('entrada', stu);
            }
        });
    }
    _openStudentModal(existing) {
        const fichas = this._fichas.list();
        const selectedFichas = new Set((existing && existing.fichaIds) || []);
        const mensalidade = existing ? (existing.mensalidadeCentavos / 100).toFixed(2) : '150.00';
        this._sheet.open(`
      <h3 style="margin-top:0">${existing ? 'Editar aluno' : 'Novo aluno'}</h3>
      <form class="form" id="frmStudent" novalidate>
        <div class="f"><label for="stNome">Nome completo</label><input id="stNome" type="text" required value="${escapeHtml(existing ? existing.nome : '')}" placeholder="Ex.: Maria Silva"></div>
        <div class="f"><label for="stTel">Telefone (apenas números)</label><input id="stTel" type="tel" value="${escapeHtml(existing ? existing.telefone : '')}" placeholder="11999998888"></div>
        <div class="f"><label for="stObj">Objetivo</label><input id="stObj" type="text" value="${escapeHtml(existing ? existing.objetivo : '')}" placeholder="Hipertrofia, Emagrecimento, Condicionamento"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div class="f"><label for="stMens">Mensalidade (R$)</label><input id="stMens" type="number" step="0.01" min="0" value="${mensalidade}"></div>
          <div class="f"><label for="stVenc">Dia vencimento</label><input id="stVenc" type="number" min="1" max="28" value="${existing ? existing.diaVencimento : 10}"></div>
        </div>
        <div class="f"><label for="stStatus">Status</label>
          <select id="stStatus">
            <option value="ativo" ${!existing || existing.status === 'ativo' ? 'selected' : ''}>Ativo</option>
            <option value="inativo" ${existing && existing.status === 'inativo' ? 'selected' : ''}>Inativo</option>
          </select>
        </div>
        <div class="f">
          <label>Fichas de treino vinculadas</label>
          <div class="glass pad" style="display:flex;flex-direction:column;gap:8px;max-height:150px;overflow:auto">
            ${fichas.length === 0
            ? '<small style="color:var(--soft)">Nenhuma ficha criada ainda em Treino › Fichas.</small>'
            : fichas
                .map(f => `<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer">
                        <input type="checkbox" class="st-ficha-chk" value="${escapeHtml(f.id)}" ${selectedFichas.has(f.id) ? 'checked' : ''}>
                        <span>${escapeHtml(f.nome)} (${(f.itens || []).length} ex.)</span>
                      </label>`)
                .join('')}
          </div>
        </div>
        <div class="f"><label for="stObs">Observações</label><textarea id="stObs" rows="2" placeholder="Restrições, lesões, anotações...">${escapeHtml(existing ? existing.observacoes : '')}</textarea></div>
        <div style="display:flex;gap:10px;margin-top:8px">
          <button type="submit" class="btn pri">Salvar aluno</button>
          <button type="button" class="btn sec" id="stCancel">Cancelar</button>
        </div>
      </form>
    `);
        document.querySelector('#stCancel').onclick = () => this._sheet.close();
        document.querySelector('#frmStudent').onsubmit = e => {
            e.preventDefault();
            try {
                const fichaIds = Array.from(document.querySelectorAll('.st-ficha-chk:checked')).map(c => c.value);
                this._svc.saveStudent({
                    id: existing ? existing.id : null,
                    nome: document.querySelector('#stNome').value,
                    telefone: document.querySelector('#stTel').value,
                    objetivo: document.querySelector('#stObj').value,
                    mensalidadeReais: document.querySelector('#stMens').value,
                    diaVencimento: document.querySelector('#stVenc').value,
                    status: document.querySelector('#stStatus').value,
                    fichaIds,
                    observacoes: document.querySelector('#stObs').value
                });
                this._sheet.close();
                this._toast.show(existing ? 'Aluno atualizado.' : 'Aluno cadastrado.');
                this.render();
            }
            catch (err) {
                this._toast.show(err.message);
            }
        };
    }
    // ---- 2. CALENDÁRIO ----
    _renderCalendar(body) {
        const [y, m] = this._calMonth.split('-').map(Number);
        const firstDay = new Date(y, m - 1, 1);
        const daysInMonth = new Date(y, m, 0).getDate();
        const startWeekday = firstDay.getDay();
        const monthName = firstDay.toLocaleDateString('pt-BR', { month: 'long' });
        const monthLabel = monthName.charAt(0).toUpperCase() + monthName.slice(1) + ' ' + y;
        const todayIso = new Date().toISOString().slice(0, 10);
        const appts = this._svc.listAppointments(this._calMonth);
        const apptsByDay = {};
        appts.forEach(a => {
            if (!apptsByDay[a.data])
                apptsByDay[a.data] = [];
            apptsByDay[a.data].push(a);
        });
        const studentsMap = new Map(this._svc.listStudents().map(s => [s.id, s]));
        const fichasMap = new Map(this._fichas.list().map(f => [f.id, f.nome]));
        const dayAppts = appts.filter(a => a.data === this._selectedDay);
        let cells = '';
        for (let i = 0; i < startWeekday; i++)
            cells += '<div class="cal-empty"></div>';
        for (let d = 1; d <= daysInMonth; d++) {
            const iso = `${this._calMonth}-${String(d).padStart(2, '0')}`;
            const list = apptsByDay[iso] || [];
            const sel = iso === this._selectedDay ? 'on' : '';
            const isToday = iso === todayIso ? 'today' : '';
            const wd = (startWeekday + d - 1) % 7;
            const isWknd = wd === 0 || wd === 6 ? 'wknd' : '';
            const preview = list
                .slice(0, 2)
                .map(a => {
                const s = studentsMap.get(a.studentId);
                return `<span class="cal-ev">${escapeHtml(a.hora)} ${escapeHtml(s ? s.nome.split(' ')[0] : 'Aluno')}</span>`;
            })
                .join('');
            const more = list.length > 2 ? `<span class="cal-more">+${list.length - 2}</span>` : '';
            cells += `<button type="button" class="cal-day ${sel} ${isToday} ${isWknd} ${list.length ? 'has' : ''}" data-cal-day="${iso}"><span class="cal-num">${d}</span><div class="cal-evs">${preview}${more}</div></button>`;
        }
        body.innerHTML = `
      <div class="stk-bento-grid">
        <div class="stk-bento-col stk-span-8">
          <div class="glass pad cal-card">
            <div class="cal-head">
              <b class="cal-title">${escapeHtml(monthLabel)}</b>
              <div class="cal-nav">
                <button type="button" class="btn sec sm" id="calToday">Hoje</button>
                <button type="button" class="ib" id="calPrev" aria-label="Mês anterior">${Icons.get('chevron-left', 18)}</button>
                <button type="button" class="ib" id="calNext" aria-label="Próximo mês">${Icons.get('chevron-right', 18)}</button>
              </div>
            </div>
            <div class="cal-wd"><span>Dom</span><span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span></div>
            <div class="cal-grid" id="calGrid">${cells}</div>
          </div>
        </div>
        <div class="stk-bento-col stk-span-4">
          <div class="sec-h" style="margin-top:0"><b>Agenda · ${escapeHtml(this._selectedDay.split('-').reverse().join('/'))}</b><button type="button" class="link" id="btnNewAppt">+ Agendar</button></div>
          <div class="glass list" id="dayApptsList">
            ${dayAppts.length === 0
            ? '<div class="empty">Nenhum aluno agendado neste dia.</div>'
            : dayAppts
                .map(a => {
                const stu = studentsMap.get(a.studentId);
                const fName = fichasMap.get(a.fichaId);
                return `
                        <div class="row" style="justify-content:space-between;gap:10px">
                          <div class="t">
                            <b>${escapeHtml(a.hora)} · ${escapeHtml(stu ? stu.nome : 'Aluno')}</b>
                            <small>${escapeHtml([fName || 'Treino livre', a.status, a.notas].filter(Boolean).join(' · '))}</small>
                          </div>
                          <div style="display:flex;gap:6px">
                            <button type="button" class="ib-xs" data-ap-ok="${escapeHtml(a.id)}" title="Marcar concluído">${Icons.get('check', 16)}</button>
                            <button type="button" class="ib-xs dng" data-ap-del="${escapeHtml(a.id)}" title="Excluir">${Icons.get('trash-2', 16)}</button>
                          </div>
                        </div>`;
            })
                .join('')}
          </div>
        </div>
      </div>
    `;
        const shiftMonth = delta => {
            const dt = new Date(y, m - 1 + delta, 1);
            this._calMonth = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
            this._selectedDay = `${this._calMonth}-01`;
            this._renderCalendar(body);
        };
        body.querySelector('#calPrev').onclick = () => shiftMonth(-1);
        body.querySelector('#calNext').onclick = () => shiftMonth(1);
        body.querySelector('#calToday').onclick = () => {
            this._calMonth = todayIso.slice(0, 7);
            this._selectedDay = todayIso;
            this._renderCalendar(body);
        };
        body.querySelector('#calGrid').addEventListener('click', e => {
            const b = e.target.closest('[data-cal-day]');
            if (!b)
                return;
            this._selectedDay = b.dataset.calDay;
            this._renderCalendar(body);
        });
        body.querySelector('#btnNewAppt').onclick = () => this._openAppointmentModal();
        body.querySelector('#dayApptsList').addEventListener('click', e => {
            const ok = e.target.closest('[data-ap-ok]');
            if (ok) {
                this._svc.setAppointmentStatus(ok.dataset.apOk, 'concluido');
                this._renderCalendar(body);
                return;
            }
            const del = e.target.closest('[data-ap-del]');
            if (del) {
                this._svc.deleteAppointment(del.dataset.apDel);
                this._renderCalendar(body);
            }
        });
    }
    _openAppointmentModal() {
        const students = this._svc.listStudents().filter(s => s.status === 'ativo');
        const fichas = this._fichas.list();
        if (!students.length) {
            this._toast.show('Cadastre pelo menos um aluno ativo primeiro.');
            return;
        }
        this._sheet.open(`
      <h3 style="margin-top:0">Agendar acompanhamento</h3>
      <form class="form" id="frmAppt" novalidate>
        <div class="f"><label for="apStu">Aluno</label>
          <select id="apStu">${students.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.nome)}</option>`).join('')}</select>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div class="f"><label for="apDate">Data</label><input id="apDate" type="date" value="${escapeHtml(this._selectedDay)}"></div>
          <div class="f"><label for="apTime">Horário</label><input id="apTime" type="time" value="08:00"></div>
        </div>
        <div class="f"><label for="apFicha">Ficha de treino (opcional)</label>
          <select id="apFicha"><option value="">Treino livre</option>${fichas.map(f => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.nome)}</option>`).join('')}</select>
        </div>
        <div class="f"><label for="apNotas">Observações</label><input id="apNotas" type="text" placeholder="Ex.: Avaliação física / Treino A"></div>
        <div style="display:flex;gap:10px;margin-top:8px">
          <button type="submit" class="btn pri">Agendar</button>
          <button type="button" class="btn sec" id="apCancel">Cancelar</button>
        </div>
      </form>
    `);
        document.querySelector('#apCancel').onclick = () => this._sheet.close();
        document.querySelector('#frmAppt').onsubmit = e => {
            e.preventDefault();
            try {
                this._svc.addAppointment({
                    studentId: document.querySelector('#apStu').value,
                    data: document.querySelector('#apDate').value,
                    hora: document.querySelector('#apTime').value,
                    fichaId: document.querySelector('#apFicha').value,
                    notas: document.querySelector('#apNotas').value
                });
                this._selectedDay = document.querySelector('#apDate').value;
                this._calMonth = this._selectedDay.slice(0, 7);
                this._sheet.close();
                this._toast.show('Agendamento salvo.');
                this.render();
            }
            catch (err) {
                this._toast.show(err.message);
            }
        };
    }
    // ---- 3. CAIXA, PAGAMENTOS E FECHAMENTO ----
    _renderCash(body) {
        const sum = this._svc.getMonthCashSummary(this._cashMonth);
        const movs = this._svc.listCashMovements(this._cashMonth);
        const studentsMap = new Map(this._svc.listStudents().map(s => [s.id, s.nome]));
        body.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px">
        <div class="f" style="margin:0"><input type="month" id="cashMonthPick" value="${escapeHtml(this._cashMonth)}" style="padding:8px 12px;border-radius:12px"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn pri" id="btnCashIn">+ Recebimento</button>
          <button type="button" class="btn sec" id="btnCashOut">- Despesa</button>
          <button type="button" class="btn sec" id="btnCashClose">${sum.closed ? 'Refechar caixa' : 'Fechar caixa do mês'}</button>
        </div>
      </div>
      <div class="glass sumbar" style="margin-bottom:16px">
        <div><small>Entradas</small><b class="num" style="color:var(--ok)">${fmtBRL(sum.entradas)}</b></div>
        <div><small>Saídas</small><b class="num" style="color:var(--bad)">${fmtBRL(sum.saidas)}</b></div>
        <div><small>Saldo (${sum.closed ? 'Fechado' : 'Aberto'})</small><b class="num">${fmtBRL(sum.saldo)}</b></div>
      </div>
      <div class="glass list" id="cashList">
        ${movs.length === 0
            ? '<div class="empty">Nenhuma movimentação registrada neste mês.</div>'
            : movs
                .map(m => {
                const sName = m.studentId ? studentsMap.get(m.studentId) : '';
                const sinal = m.tipo === 'saida' ? '-' : '+';
                const cor = m.tipo === 'saida' ? 'var(--bad)' : 'var(--ok)';
                return `
                    <div class="row" style="justify-content:space-between;gap:12px">
                      <div class="t">
                        <b>${escapeHtml(m.descricao)}${sName ? ` · ${escapeHtml(sName)}` : ''}</b>
                        <small>${escapeHtml(m.data.split('-').reverse().join('/'))} · ${escapeHtml(m.forma.toUpperCase())}</small>
                      </div>
                      <div style="display:flex;align-items:center;gap:10px">
                        <b class="v num" style="color:${cor}">${sinal} ${fmtBRL(m.valorCentavos)}</b>
                        <button type="button" class="ib-xs dng" data-cx-del="${escapeHtml(m.id)}" aria-label="Excluir">${Icons.get('trash-2', 16)}</button>
                      </div>
                    </div>`;
            })
                .join('')}
      </div>
    `;
        body.querySelector('#cashMonthPick').onchange = e => {
            if (e.target.value) {
                this._cashMonth = e.target.value;
                this._renderCash(body);
            }
        };
        body.querySelector('#btnCashIn').onclick = () => this._openCashModal('entrada', null);
        body.querySelector('#btnCashOut').onclick = () => this._openCashModal('saida', null);
        body.querySelector('#btnCashClose').onclick = () => {
            this._svc.closeMonthCash(this._cashMonth);
            this._toast.show(`Caixa de ${this._cashMonth} fechado com saldo ${fmtBRL(sum.saldo)}.`);
            this._renderCash(body);
        };
        body.querySelector('#cashList').addEventListener('click', e => {
            const del = e.target.closest('[data-cx-del]');
            if (del) {
                this._svc.deleteCashMovement(del.dataset.cxDel);
                this._renderCash(body);
            }
        });
    }
    _openCashModal(tipo, student = null) {
        const students = this._svc.listStudents();
        const defaultVal = student ? (student.mensalidadeCentavos / 100).toFixed(2) : '';
        const defaultDesc = student ? `Mensalidade` : tipo === 'saida' ? 'Despesa operacional' : 'Recebimento';
        this._sheet.open(`
      <h3 style="margin-top:0">${tipo === 'saida' ? 'Lançar despesa' : 'Registrar pagamento / entrada'}</h3>
      <form class="form" id="frmCash" novalidate>
        ${tipo === 'entrada'
            ? `<div class="f"><label for="cxStu">Aluno (opcional)</label>
                <select id="cxStu">
                  <option value="">Avulso / Sem vínculo</option>
                  ${students.map(s => `<option value="${escapeHtml(s.id)}" ${student && student.id === s.id ? 'selected' : ''}>${escapeHtml(s.nome)}</option>`).join('')}
                </select>
              </div>`
            : ''}
        <div class="f"><label for="cxDesc">Descrição</label><input id="cxDesc" type="text" value="${escapeHtml(defaultDesc)}" required></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div class="f"><label for="cxVal">Valor (R$)</label><input id="cxVal" type="number" step="0.01" min="0.01" value="${defaultVal}" required></div>
          <div class="f"><label for="cxDate">Data</label><input id="cxDate" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
        </div>
        <div class="f"><label for="cxForma">Forma de pagamento</label>
          <select id="cxForma">
            <option value="pix">PIX</option>
            <option value="cartao">Cartão</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="transferencia">Transferência</option>
          </select>
        </div>
        <div style="display:flex;gap:10px;margin-top:8px">
          <button type="submit" class="btn pri">Confirmar</button>
          <button type="button" class="btn sec" id="cxCancel">Cancelar</button>
        </div>
      </form>
    `);
        document.querySelector('#cxCancel').onclick = () => this._sheet.close();
        document.querySelector('#frmCash').onsubmit = e => {
            e.preventDefault();
            try {
                const stuEl = document.querySelector('#cxStu');
                this._svc.addCashMovement({
                    tipo,
                    studentId: stuEl ? stuEl.value : '',
                    descricao: document.querySelector('#cxDesc').value,
                    valorReais: document.querySelector('#cxVal').value,
                    data: document.querySelector('#cxDate').value,
                    forma: document.querySelector('#cxForma').value
                });
                this._cashMonth = document.querySelector('#cxDate').value.slice(0, 7);
                this._sheet.close();
                this._toast.show(tipo === 'saida' ? 'Despesa lançada.' : 'Pagamento registrado no caixa.');
                this.render();
            }
            catch (err) {
                this._toast.show(err.message);
            }
        };
    }
}
