// @ts-nocheck
/**
 * Serviço de Aplicação — Modo Profissional (Academia, Personal, Treinador)
 * Gerencia:
 * - Perfil ativo: 'aluno' | 'profissional' (subtipos: 'Academia' | 'Personal' | 'Treinador')
 * - CRUD de Alunos e vínculo com Fichas de Treino
 * - Calendário de acompanhamento de alunos (agendamentos)
 * - Caixa, Pagamentos de mensalidades e Fechamentos mensais
 */
export class StudentManagementService {
    constructor(storage) {
        this._storage = storage;
    }
    _ensure(st) {
        if (!st.profileRole)
            st.profileRole = 'aluno';
        if (!st.professionalType)
            st.professionalType = 'Personal';
        if (!Array.isArray(st.students))
            st.students = [];
        if (!Array.isArray(st.studentAppointments))
            st.studentAppointments = [];
        if (!Array.isArray(st.cashMovements))
            st.cashMovements = [];
        if (!Array.isArray(st.cashClosings))
            st.cashClosings = [];
        return st;
    }
    getProfile() {
        const st = this._ensure(this._storage.loadState());
        return { role: st.profileRole, professionalType: st.professionalType };
    }
    setProfile(role, professionalType = 'Personal') {
        const st = this._ensure(this._storage.loadState());
        st.profileRole = role === 'profissional' ? 'profissional' : 'aluno';
        if (['Academia', 'Personal', 'Treinador'].includes(professionalType)) {
            st.professionalType = professionalType;
        }
        this._storage.saveState(st);
        return this.getProfile();
    }
    // ---- ALUNOS ----
    listStudents() {
        return this._ensure(this._storage.loadState()).students;
    }
    saveStudent(data) {
        const nome = String(data.nome || '').trim();
        if (nome.length < 2)
            throw new Error('Informe o nome do aluno.');
        const st = this._ensure(this._storage.loadState());
        const mensalidadeCentavos = Math.max(0, Math.round(Number(data.mensalidadeReais || 0) * 100));
        const diaVencimento = Math.min(28, Math.max(1, Math.trunc(Number(data.diaVencimento || 10))));
        const fichaIds = Array.isArray(data.fichaIds) ? Array.from(new Set(data.fichaIds.map(String))) : [];
        if (data.id) {
            const idx = st.students.findIndex(s => s.id === data.id);
            if (idx === -1)
                throw new Error('Aluno não encontrado.');
            st.students[idx] = {
                ...st.students[idx],
                nome,
                telefone: String(data.telefone || '').replace(/\D+/g, '').slice(0, 11),
                objetivo: String(data.objetivo || '').trim(),
                mensalidadeCentavos,
                diaVencimento,
                status: data.status === 'inativo' ? 'inativo' : 'ativo',
                fichaIds,
                observacoes: String(data.observacoes || '').trim()
            };
            this._storage.saveState(st);
            return st.students[idx];
        }
        const item = {
            id: 'alu_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            nome,
            telefone: String(data.telefone || '').replace(/\D+/g, '').slice(0, 11),
            objetivo: String(data.objetivo || '').trim(),
            mensalidadeCentavos,
            diaVencimento,
            status: data.status === 'inativo' ? 'inativo' : 'ativo',
            fichaIds,
            observacoes: String(data.observacoes || '').trim(),
            criadoEm: new Date().toISOString().slice(0, 10)
        };
        st.students.unshift(item);
        this._storage.saveState(st);
        return item;
    }
    deleteStudent(id) {
        const st = this._ensure(this._storage.loadState());
        st.students = st.students.filter(s => s.id !== id);
        st.studentAppointments = st.studentAppointments.filter(a => a.studentId !== id);
        this._storage.saveState(st);
    }
    // ---- CALENDÁRIO ----
    listAppointments(monthPrefix = null) {
        const all = this._ensure(this._storage.loadState()).studentAppointments;
        if (!monthPrefix)
            return all;
        return all.filter(a => String(a.data || '').startsWith(monthPrefix));
    }
    addAppointment({ studentId, data, hora, fichaId = '', notas = '' }) {
        if (!studentId)
            throw new Error('Selecione um aluno.');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data || '')))
            throw new Error('Data inválida.');
        const st = this._ensure(this._storage.loadState());
        const ap = {
            id: 'ag_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
            studentId,
            data,
            hora: String(hora || '08:00').slice(0, 5),
            fichaId: String(fichaId || ''),
            status: 'agendado',
            notas: String(notas || '').trim()
        };
        st.studentAppointments.push(ap);
        st.studentAppointments.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
        this._storage.saveState(st);
        return ap;
    }
    setAppointmentStatus(id, status) {
        const st = this._ensure(this._storage.loadState());
        const ap = st.studentAppointments.find(a => a.id === id);
        if (!ap)
            return;
        ap.status = ['agendado', 'concluido', 'falta'].includes(status) ? status : 'agendado';
        this._storage.saveState(st);
    }
    deleteAppointment(id) {
        const st = this._ensure(this._storage.loadState());
        st.studentAppointments = st.studentAppointments.filter(a => a.id !== id);
        this._storage.saveState(st);
    }
    // ---- CAIXA, PAGAMENTOS E FECHAMENTO ----
    listCashMovements(monthPrefix = null) {
        const all = this._ensure(this._storage.loadState()).cashMovements;
        if (!monthPrefix)
            return all;
        return all.filter(m => String(m.data || '').startsWith(monthPrefix));
    }
    addCashMovement({ tipo, categoria = 'mensalidade', studentId = '', descricao = '', valorReais, data, forma = 'pix' }) {
        const valorCentavos = Math.round(Number(valorReais || 0) * 100);
        if (!Number.isFinite(valorCentavos) || valorCentavos <= 0)
            throw new Error('Informe um valor maior que zero.');
        const st = this._ensure(this._storage.loadState());
        const mov = {
            id: 'cx_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
            tipo: tipo === 'saida' ? 'saida' : 'entrada',
            categoria,
            studentId: String(studentId || ''),
            descricao: String(descricao || '').trim() || (tipo === 'saida' ? 'Despesa' : 'Mensalidade'),
            valorCentavos,
            data: /^\d{4}-\d{2}-\d{2}$/.test(String(data || '')) ? data : new Date().toISOString().slice(0, 10),
            forma: ['pix', 'cartao', 'dinheiro', 'transferencia'].includes(forma) ? forma : 'pix'
        };
        st.cashMovements.unshift(mov);
        this._storage.saveState(st);
        return mov;
    }
    deleteCashMovement(id) {
        const st = this._ensure(this._storage.loadState());
        st.cashMovements = st.cashMovements.filter(m => m.id !== id);
        this._storage.saveState(st);
    }
    getMonthCashSummary(monthPrefix) {
        const movs = this.listCashMovements(monthPrefix);
        let entradas = 0;
        let saidas = 0;
        for (const m of movs) {
            if (m.tipo === 'saida')
                saidas += m.valorCentavos || 0;
            else
                entradas += m.valorCentavos || 0;
        }
        const closings = this._ensure(this._storage.loadState()).cashClosings;
        const closed = closings.find(c => c.mes === monthPrefix) || null;
        return { entradas, saidas, saldo: entradas - saidas, count: movs.length, closed };
    }
    closeMonthCash(monthPrefix) {
        const st = this._ensure(this._storage.loadState());
        const sum = this.getMonthCashSummary(monthPrefix);
        const rec = {
            id: 'fch_' + Date.now().toString(36),
            mes: monthPrefix,
            totalEntradas: sum.entradas,
            totalSaidas: sum.saidas,
            saldo: sum.saldo,
            fechadoEm: new Date().toISOString()
        };
        st.cashClosings = st.cashClosings.filter(c => c.mes !== monthPrefix);
        st.cashClosings.unshift(rec);
        this._storage.saveState(st);
        return rec;
    }
}
