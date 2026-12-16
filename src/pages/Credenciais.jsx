import React, { useState, useEffect } from 'react';
import api from '../services/api';
import tissApi from '../services/tiss';
import { Key, Plus, X, Edit2, Trash2, Loader2, ShieldAlert, Eye, EyeOff, ExternalLink, CheckCircle, AlertTriangle } from 'lucide-react';

export default function Credenciais() {
    const [credentials, setCredentials] = useState([]);
    const [users, setUsers] = useState([]);
    const [convenios, setConvenios] = useState([]);
    const [cboOpcoes, setCboOpcoes] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    // Modal state
    const [showModal, setShowModal] = useState(false);
    const [modalMode, setModalMode] = useState('create'); // 'create' | 'edit'
    const [selectedId, setSelectedId] = useState(null);

    const [form, setForm] = useState({
        user_id: '',
        id_convenio: '',
        login: '',
        senha: '',
        cod_prestador: '',
        login_fat: '',
        senha_fat: '',
        url_portal_fat: '',
        cnes: '',
        nome_profissional_exec: '',
        conselho_exec: '',
        numero_conselho_exec: '',
        uf_exec: '',
        cbo_exec: '',
    });

    const [showSenhaAuth, setShowSenhaAuth] = useState(false);
    const [showSenhaFat, setShowSenhaFat] = useState(false);

    useEffect(() => {
        loadAll();
    }, []);

    const loadAll = async () => {
        setLoading(true);
        setError('');
        try {
            const currentUid = parseInt(localStorage.getItem('user_id') || '0');
            const currentUsername = localStorage.getItem('username') || 'Sua Clínica';

            const [credRes, convRes, cboRes] = await Promise.all([
                api.get('/convenios/credentials'),
                api.get('/convenios/').catch(() => api.get('/convenios/all')).catch(() => ({ data: [] })),
                tissApi.listarCbo().catch(() => []),
            ]);

            setCredentials(credRes.data || []);
            setConvenios(convRes.data || []);
            setCboOpcoes(cboRes || []);

            // Try to load admin users, fallback to current user for Gestors
            try {
                const uRes = await api.get('/auth/admin/users');
                if (uRes.data && uRes.data.length > 0) {
                    setUsers(uRes.data);
                } else {
                    setUsers([{ id: currentUid, username: currentUsername }]);
                }
            } catch {
                setUsers([{ id: currentUid, username: currentUsername }]);
            }
        } catch (err) {
            setError('Erro ao carregar dados: ' + (err.response?.data?.detail || err.message));
        } finally {
            setLoading(false);
        }
    };

    const handleOpenCreate = () => {
        const currentUid = parseInt(localStorage.getItem('user_id') || '0');
        setModalMode('create');
        setSelectedId(null);
        setForm({
            user_id: users[0]?.id || currentUid,
            id_convenio: convenios[0]?.id_convenio || '',
            login: '',
            senha: '',
            cod_prestador: '',
            login_fat: '',
            senha_fat: '',
            url_portal_fat: '',
            cnes: '',
            nome_profissional_exec: '',
            conselho_exec: '',
            numero_conselho_exec: '',
            uf_exec: '',
            cbo_exec: '',
        });
        setShowSenhaAuth(false);
        setShowSenhaFat(false);
        setShowModal(true);
    };

    const handleOpenEdit = (cred) => {
        setModalMode('edit');
        setSelectedId(cred.id);
        setForm({
            user_id: cred.user_id,
            id_convenio: cred.id_convenio,
            login: cred.login || '',
            senha: '', // Don't pre-fill password (security)
            cod_prestador: cred.cod_prestador || '',
            login_fat: cred.login_fat || '',
            senha_fat: '',
            url_portal_fat: cred.url_portal_fat || '',
            cnes: cred.cnes || '',
            nome_profissional_exec: cred.nome_profissional_exec || '',
            conselho_exec: cred.conselho_exec || '',
            numero_conselho_exec: cred.numero_conselho_exec || '',
            uf_exec: cred.uf_exec || '',
            cbo_exec: cred.cbo_exec || '',
        });
        setShowSenhaAuth(false);
        setShowSenhaFat(false);
        setShowModal(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setError('');
        try {
            if (modalMode === 'create') {
                const uid = parseInt(form.user_id);
                const cid = parseInt(form.id_convenio);
                if (isNaN(uid) || isNaN(cid)) {
                    setError('Selecione um usuário e convênio válidos.');
                    setSaving(false);
                    return;
                }
                await api.post('/convenios/credentials', {
                    ...form,
                    user_id: uid,
                    id_convenio: cid
                });
            } else {
                await api.put(`/convenios/credentials/${selectedId}`, {
                    login: form.login,
                    senha: form.senha || undefined, // Send only if filled
                    cod_prestador: form.cod_prestador,
                    login_fat: form.login_fat,
                    senha_fat: form.senha_fat || undefined,
                    url_portal_fat: form.url_portal_fat,
                    cnes: form.cnes,
                    nome_profissional_exec: form.nome_profissional_exec,
                    conselho_exec: form.conselho_exec,
                    numero_conselho_exec: form.numero_conselho_exec,
                    uf_exec: form.uf_exec,
                    cbo_exec: form.cbo_exec,
                });
            }
            setShowModal(false);
            loadAll();
        } catch (err) {
            setError('Erro ao salvar credenciais: ' + (err.response?.data?.detail || err.message));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm('Deseja realmente excluir estas credenciais?')) return;
        setLoading(true);
        try {
            await api.delete(`/convenios/credentials/${id}`);
            loadAll();
        } catch (err) {
            alert('Erro ao excluir: ' + (err.response?.data?.detail || err.message));
            setLoading(false);
        }
    };

    return (
        <div className="flex flex-col h-full bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-2xl">
            {/* Header */}
            <div className="p-6 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-400">
                        <Key size={24} />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-slate-100">Gestão de Credenciais</h1>
                        <p className="text-sm text-slate-400">Gerencie contas, senhas criptografadas e códigos de prestador para integração.</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={handleOpenCreate}
                    disabled={loading || convenios.length === 0}
                    className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors disabled:opacity-50"
                >
                    <Plus size={16} /> Nova Credencial
                </button>
            </div>

            {/* Error Message */}
            {error && (
                <div className="m-6 p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg flex justify-between items-center text-sm">
                    <div className="flex items-center gap-2">
                        <ShieldAlert size={16} />
                        <span>{error}</span>
                    </div>
                    <button type="button" onClick={() => setError('')} className="text-red-400 hover:text-white">
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* Table */}
            <div className="flex-1 overflow-auto p-6">
                {loading ? (
                    <div className="text-center text-slate-500 py-12">Carregando credenciais...</div>
                ) : credentials.length === 0 ? (
                    <div className="text-center text-slate-500 py-12">
                        <Key size={48} className="mx-auto mb-4 opacity-50 text-indigo-400" />
                        <p>Nenhuma credencial de convênio cadastrada.</p>
                        <p className="text-xs mt-1 text-slate-600">Clique em "Nova Credencial" para configurar um acesso.</p>
                    </div>
                ) : (
                    <table className="w-full text-left text-sm text-slate-300">
                        <thead className="text-xs uppercase bg-slate-800/80 text-slate-400 font-semibold border-b border-slate-700">
                            <tr>
                                <th className="px-4 py-3">Usuário</th>
                                <th className="px-4 py-3">Convênio</th>
                                <th className="px-4 py-3">Cód. Prestador</th>
                                <th className="px-4 py-3">CNES / Executante TISS</th>
                                <th className="px-4 py-3">Login (Autorização)</th>
                                <th className="px-4 py-3">Senha (Aut)</th>
                                <th className="px-4 py-3">Login (Faturamento)</th>
                                <th className="px-4 py-3">Senha (Fat)</th>
                                <th className="px-4 py-3">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-700/50">
                            {credentials.map((cred) => (
                                <tr key={cred.id} className="hover:bg-slate-800/30 transition-colors">
                                    <td className="px-4 py-3 font-semibold text-slate-200">{cred.username}</td>
                                    <td className="px-4 py-3">
                                        <span className="px-2 py-0.5 rounded text-xs bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                                            {cred.nome_convenio}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 font-mono text-xs text-slate-400">{cred.cod_prestador || '-'}</td>
                                    <td className="px-4 py-3 text-xs">
                                        {cred.cnes ? (
                                            <span
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono bg-emerald-500/10 text-emerald-300 border border-emerald-500/25"
                                                title={`CNES: ${cred.cnes}${cred.cbo_exec ? ` · CBO: ${cred.cbo_exec}` : ''}${cred.conselho_exec ? ` · ${cred.conselho_exec} ${cred.numero_conselho_exec || ''}/${cred.uf_exec || ''}` : ''}`}
                                            >
                                                <CheckCircle size={11} /> {cred.cnes}
                                                {cred.cbo_exec && <span className="text-slate-400">· CBO {cred.cbo_exec}</span>}
                                            </span>
                                        ) : (
                                            <span
                                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/25 text-[10px]"
                                                title="CNES não informado — exigido pelo Checklist Pré-Lote TISS (V3) na geração de XML"
                                            >
                                                <AlertTriangle size={11} /> Pendente CNES
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 font-mono text-xs text-slate-300">{cred.login || '-'}</td>
                                    <td className="px-4 py-3">
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                                            cred.has_senha 
                                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                                                : 'bg-slate-800 text-slate-500 border-slate-700'
                                        }`}>
                                            {cred.has_senha ? 'DEFINIDA' : 'NÃO DEFINIDA'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 font-mono text-xs text-slate-300">{cred.login_fat || '-'}</td>
                                    <td className="px-4 py-3">
                                        <span className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                                            cred.has_senha_fat 
                                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                                                : 'bg-slate-800 text-slate-500 border-slate-700'
                                        }`}>
                                            {cred.has_senha_fat ? 'DEFINIDA' : 'NÃO DEFINIDA'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-3">
                                            <button
                                                onClick={() => handleOpenEdit(cred)}
                                                className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 text-xs"
                                                title="Editar Credenciais"
                                            >
                                                <Edit2 size={14} /> Editar
                                            </button>
                                            <button
                                                onClick={() => handleDelete(cred.id)}
                                                className="text-rose-400 hover:text-rose-300 flex items-center gap-1 text-xs font-medium"
                                                title="Excluir"
                                            >
                                                <Trash2 size={14} /> Excluir
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Modal Criar/Editar */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl shadow-2xl p-6 overflow-y-auto max-h-[90vh]">
                        <div className="flex justify-between items-center mb-6 border-b border-slate-800 pb-3">
                            <h3 className="text-lg font-semibold text-slate-100">
                                {modalMode === 'create' ? 'Configurar Novas Credenciais' : 'Editar Credenciais'}
                            </h3>
                            <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-white">
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-6">
                            {/* Grid 2 colunas para Usuario e Convenio */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Usuário</label>
                                    <select
                                        value={form.user_id}
                                        onChange={e => setForm({ ...form, user_id: e.target.value })}
                                        disabled={modalMode === 'edit'}
                                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:ring-indigo-500 focus:border-indigo-500 disabled:opacity-50"
                                        required
                                    >
                                        {users.map(u => (
                                            <option key={u.id} value={u.id}>{u.username}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Convênio</label>
                                    <select
                                        value={form.id_convenio}
                                        onChange={e => setForm({ ...form, id_convenio: e.target.value })}
                                        disabled={modalMode === 'edit'}
                                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:ring-indigo-500 focus:border-indigo-500 disabled:opacity-50"
                                        required
                                    >
                                        {convenios.map(c => (
                                            <option key={c.id_convenio} value={c.id_convenio}>{c.nome}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Seção Portal Autorização */}
                            <div className="bg-slate-800/40 p-4 rounded-lg border border-slate-800 space-y-4">
                                <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Portal de Autorização</h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">Login</label>
                                        <input
                                            type="text"
                                            value={form.login}
                                            onChange={e => setForm({ ...form, login: e.target.value })}
                                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:ring-indigo-500 focus:border-indigo-500"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">Senha</label>
                                        <div className="relative">
                                            <input
                                                type={showSenhaAuth ? "text" : "password"}
                                                value={form.senha}
                                                onChange={e => setForm({ ...form, senha: e.target.value })}
                                                placeholder={modalMode === 'edit' ? "Deixe em branco para não alterar" : "Senha de acesso"}
                                                className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-3 pr-10 py-2 text-sm text-slate-200 focus:ring-indigo-500 focus:border-indigo-500"
                                                required={modalMode === 'create'}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowSenhaAuth(!showSenhaAuth)}
                                                className="absolute right-3 top-2 text-slate-400 hover:text-white"
                                            >
                                                {showSenhaAuth ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">Código de Prestador (IPASGO/Unimed)</label>
                                    <input
                                        type="text"
                                        value={form.cod_prestador}
                                        onChange={e => setForm({ ...form, cod_prestador: e.target.value })}
                                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:ring-indigo-500 focus:border-indigo-500"
                                    />
                                </div>
                            </div>

                            {/* Seção Portal Faturamento */}
                            <div className="bg-slate-800/40 p-4 rounded-lg border border-slate-800 space-y-4">
                                <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Portal de Faturamento (Opcional)</h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">Login Faturamento</label>
                                        <input
                                            type="text"
                                            value={form.login_fat}
                                            onChange={e => setForm({ ...form, login_fat: e.target.value })}
                                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:ring-indigo-500 focus:border-indigo-500"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">Senha Faturamento</label>
                                        <div className="relative">
                                            <input
                                                type={showSenhaFat ? "text" : "password"}
                                                value={form.senha_fat}
                                                onChange={e => setForm({ ...form, senha_fat: e.target.value })}
                                                placeholder={modalMode === 'edit' ? "Deixe em branco para não alterar" : "Senha de faturamento"}
                                                className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-3 pr-10 py-2 text-sm text-slate-200 focus:ring-indigo-500 focus:border-indigo-500"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowSenhaFat(!showSenhaFat)}
                                                className="absolute right-3 top-2 text-slate-400 hover:text-white"
                                            >
                                                {showSenhaFat ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs text-slate-400 mb-1">URL do Portal de Faturamento</label>
                                    <input
                                        type="url"
                                        value={form.url_portal_fat}
                                        onChange={e => setForm({ ...form, url_portal_fat: e.target.value })}
                                        placeholder="https://..."
                                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:ring-indigo-500 focus:border-indigo-500"
                                    />
                                </div>
                            </div>

                            {/* Seção Dados TISS do Prestador Executante (XML / Checklist V3) */}
                            <div className="bg-slate-800/40 p-4 rounded-lg border border-sky-500/20 space-y-4">
                                <div>
                                    <h4 className="text-xs font-bold text-sky-400 uppercase tracking-wider">
                                        Identificação TISS do Prestador Executante (XML / Checklist V3)
                                    </h4>
                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                        Campos utilizados na validação pré-lote e emissão do XML TISS para a operadora.
                                    </p>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">CNES (7 dígitos)</label>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={7}
                                            placeholder="Ex: 2518412"
                                            value={form.cnes}
                                            onChange={e => setForm({ ...form, cnes: e.target.value.replace(/\D/g, '').slice(0, 7) })}
                                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-200 focus:ring-sky-500 focus:border-sky-500"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">CBO Executante</label>
                                        <input
                                            type="text"
                                            list="tiss-cbo-list"
                                            maxLength={6}
                                            placeholder="Ex: 251510"
                                            value={form.cbo_exec}
                                            onChange={e => setForm({ ...form, cbo_exec: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-200 focus:ring-sky-500 focus:border-sky-500"
                                        />
                                        <datalist id="tiss-cbo-list">
                                            {cboOpcoes.map(c => (
                                                <option key={c.codigo} value={c.codigo}>{c.codigo} — {c.descricao}</option>
                                            ))}
                                        </datalist>
                                    </div>
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">Nome Responsável Executante</label>
                                        <input
                                            type="text"
                                            placeholder="Nome no XML TISS (opcional)"
                                            value={form.nome_profissional_exec}
                                            onChange={e => setForm({ ...form, nome_profissional_exec: e.target.value })}
                                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:ring-sky-500 focus:border-sky-500"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">Conselho Profissional</label>
                                        <select
                                            value={form.conselho_exec}
                                            onChange={e => setForm({ ...form, conselho_exec: e.target.value })}
                                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:ring-sky-500 focus:border-sky-500"
                                        >
                                            <option value="">— Opcional —</option>
                                            <option value="CRM">CRM</option>
                                            <option value="CRP">CRP</option>
                                            <option value="CREFONO">CREFONO (CRFa)</option>
                                            <option value="CREFITO">CREFITO</option>
                                            <option value="CRN">CRN</option>
                                            <option value="COREN">COREN</option>
                                            <option value="CREF">CREF</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">Nº no Conselho</label>
                                        <input
                                            type="text"
                                            placeholder="Ex: 12345"
                                            value={form.numero_conselho_exec}
                                            onChange={e => setForm({ ...form, numero_conselho_exec: e.target.value })}
                                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-200 focus:ring-sky-500 focus:border-sky-500"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-slate-400 mb-1">UF do Conselho</label>
                                        <input
                                            type="text"
                                            maxLength={2}
                                            placeholder="GO"
                                            value={form.uf_exec}
                                            onChange={e => setForm({ ...form, uf_exec: e.target.value.toUpperCase().slice(0, 2) })}
                                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono uppercase text-slate-200 focus:ring-sky-500 focus:border-sky-500"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Footer Buttons */}
                            <div className="pt-4 flex justify-end gap-3 border-t border-slate-855">
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    disabled={saving}
                                    className="px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 rounded-lg disabled:opacity-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-2 font-medium"
                                >
                                    {saving ? <><Loader2 size={14} className="animate-spin" /> Salvando...</> : 'Salvar'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
