import React, { useState, useEffect } from 'react';
import api from '../services/api';
import {
    Link2, Plus, EyeOff, RefreshCw, Loader2, Check, AlertCircle, Filter, Zap, X
} from 'lucide-react';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';

const getStatusBadgeClass = (status) => {
    const s = String(status || '').toLowerCase();
    if (s === 'conflito') return 'bg-red-500/10 text-red-400 border border-red-500/20';
    if (s === 'ativo' || s === 'vinculado') return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
    if (s === 'pendente') return 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
    return 'bg-slate-800 text-slate-300 border border-slate-700';
};

const formatarData = (val) => {
    if (!val) return '—';
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    return d.toLocaleString('pt-BR');
};

export default function GestaoMapeamentos() {
    const [resumo, setResumo] = useState([]);
    const [mapeamentos, setMapeamentos] = useState([]);
    const [filtroIntegrador, setFiltroIntegrador] = useState('');
    const [filtroEntidade, setFiltroEntidade] = useState('');
    const [selectedIds, setSelectedIds] = useState([]);

    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [rowBusyId, setRowBusyId] = useState(null);
    const [bulkLoading, setBulkLoading] = useState(false);
    const [reconciliando, setReconciliando] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // Modal Vincular (sugestões + ID canônico livre)
    const [vincularTarget, setVincularTarget] = useState(null);
    const [sugestoes, setSugestoes] = useState([]);
    const [sugestoesLoading, setSugestoesLoading] = useState(false);
    const [idCanonicoInput, setIdCanonicoInput] = useState('');
    const [observacaoInput, setObservacaoInput] = useState('');
    const [vincularErro, setVincularErro] = useState('');

    // Modal Criar e Vincular (novo nome canônico)
    const [criarTarget, setCriarTarget] = useState(null);
    const [novoNomeInput, setNovoNomeInput] = useState('');
    const [criarErro, setCriarErro] = useState('');

    // Modal Vínculo em Lote
    const [showLoteModal, setShowLoteModal] = useState(false);
    const [loteIdCanonico, setLoteIdCanonico] = useState('');
    const [loteObservacao, setLoteObservacao] = useState('');
    const [loteErro, setLoteErro] = useState('');

    useEffect(() => {
        loadData();
    }, [filtroIntegrador, filtroEntidade]);

    const loadData = async () => {
        setLoading(true);
        setError('');
        try {
            const params = {};
            if (filtroIntegrador) params.id_integrador = filtroIntegrador;
            if (filtroEntidade) params.entidade = filtroEntidade;

            const [resumoRes, pendRes] = await Promise.all([
                api.get('/mapeamentos/resumo').catch(() => ({ data: { resumo: [] } })),
                api.get('/mapeamentos/pendentes', { params })
            ]);

            setResumo(resumoRes.data?.resumo || []);
            setMapeamentos(pendRes.data?.mapeamentos || []);
            setSelectedIds([]);
        } catch (err) {
            console.error(err);
            setError('Erro ao carregar fila de mapeamentos');
        } finally {
            setLoading(false);
        }
    };

    const toggleSelecao = (id) => {
        setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    };

    const toggleSelecionarTodos = () => {
        setSelectedIds(prev => prev.length === mapeamentos.length ? [] : mapeamentos.map(m => m.id));
    };

    const handleAbrirVincular = async (m) => {
        setVincularTarget(m);
        setIdCanonicoInput('');
        setObservacaoInput('');
        setVincularErro('');
        setSugestoes([]);
        setSugestoesLoading(true);
        try {
            const res = await api.get(`/mapeamentos/${m.id}/sugestoes`);
            setSugestoes(res.data?.sugestoes || []);
        } catch (err) {
            console.error(err);
            setVincularErro('Erro ao carregar sugestões de vínculo');
        } finally {
            setSugestoesLoading(false);
        }
    };

    const handleVincular = async (e) => {
        e.preventDefault();
        if (!vincularTarget) return;
        if (!idCanonicoInput) {
            setVincularErro('Informe o ID canônico (clique numa sugestão ou digite o ID).');
            return;
        }
        setSaving(true);
        setVincularErro('');
        try {
            const body = { id_canonico: parseInt(idCanonicoInput) };
            if (observacaoInput) body.observacao = observacaoInput;
            await api.post(`/mapeamentos/${vincularTarget.id}/vincular`, body);
            setSuccessMsg(`Mapeamento #${vincularTarget.id} vinculado ao canônico #${parseInt(idCanonicoInput)} com sucesso!`);
            setTimeout(() => setSuccessMsg(''), 5000);
            setVincularTarget(null);
            await loadData();
        } catch (err) {
            setVincularErro('Erro ao vincular: ' + (err.response?.data?.detail || err.message));
        } finally {
            setSaving(false);
        }
    };

    const handleAbrirCriar = (m) => {
        setCriarTarget(m);
        setNovoNomeInput(m.nome_externo || '');
        setCriarErro('');
    };

    const handleCriarEVincular = async (e) => {
        e.preventDefault();
        if (!criarTarget) return;
        if (!novoNomeInput.trim()) {
            setCriarErro('Informe o nome do novo registro canônico.');
            return;
        }
        setSaving(true);
        setCriarErro('');
        try {
            const res = await api.post(`/mapeamentos/${criarTarget.id}/criar-e-vincular`, { nome: novoNomeInput.trim() });
            const novoId = res.data?.id_canonico;
            setSuccessMsg(`Novo canônico criado${novoId ? ` (#${novoId})` : ''} e vinculado ao mapeamento #${criarTarget.id} com sucesso!`);
            setTimeout(() => setSuccessMsg(''), 5000);
            setCriarTarget(null);
            await loadData();
        } catch (err) {
            setCriarErro('Erro ao criar e vincular: ' + (err.response?.data?.detail || err.message));
        } finally {
            setSaving(false);
        }
    };

    const handleIgnorar = async (m) => {
        if (!window.confirm(`Ignorar o mapeamento #${m.id} (${m.nome_externo || m.id_externo})?`)) return;
        setRowBusyId(m.id);
        setError('');
        try {
            await api.post(`/mapeamentos/${m.id}/ignorar`);
            setSuccessMsg(`Mapeamento #${m.id} ignorado com sucesso!`);
            setTimeout(() => setSuccessMsg(''), 5000);
            await loadData();
        } catch (err) {
            setError('Erro ao ignorar mapeamento: ' + (err.response?.data?.detail || err.message));
        } finally {
            setRowBusyId(null);
        }
    };

    const handleAbrirLote = () => {
        setLoteIdCanonico('');
        setLoteObservacao('');
        setLoteErro('');
        setShowLoteModal(true);
    };

    const handleVincularLote = async (e) => {
        e.preventDefault();
        if (!loteIdCanonico) {
            setLoteErro('Informe o ID canônico para o vínculo em lote.');
            return;
        }
        setBulkLoading(true);
        setLoteErro('');
        let ok = 0;
        let falhas = 0;
        try {
            for (const id of selectedIds) {
                try {
                    const body = { id_canonico: parseInt(loteIdCanonico) };
                    if (loteObservacao) body.observacao = loteObservacao;
                    await api.post(`/mapeamentos/${id}/vincular`, body);
                    ok += 1;
                } catch (rowErr) {
                    falhas += 1;
                }
            }
            setShowLoteModal(false);
            setSuccessMsg(`Vínculo em lote concluído: ${ok} mapeamento(s) vinculado(s)${falhas > 0 ? `, ${falhas} falha(s)` : ''}.`);
            setTimeout(() => setSuccessMsg(''), 6000);
            await loadData();
        } finally {
            setBulkLoading(false);
        }
    };

    const handleIgnorarLote = async () => {
        if (!window.confirm(`Ignorar ${selectedIds.length} mapeamento(s) selecionado(s)?`)) return;
        setBulkLoading(true);
        setError('');
        let ok = 0;
        let falhas = 0;
        try {
            for (const id of selectedIds) {
                try {
                    await api.post(`/mapeamentos/${id}/ignorar`);
                    ok += 1;
                } catch (rowErr) {
                    falhas += 1;
                }
            }
            setSuccessMsg(`Ação em lote concluída: ${ok} mapeamento(s) ignorado(s)${falhas > 0 ? `, ${falhas} falha(s)` : ''}.`);
            setTimeout(() => setSuccessMsg(''), 6000);
            await loadData();
        } finally {
            setBulkLoading(false);
        }
    };

    const handleReconciliar = async () => {
        setReconciliando(true);
        setError('');
        setSuccessMsg('');
        try {
            const body = {};
            if (filtroIntegrador) body.id_integrador = parseInt(filtroIntegrador);
            if (filtroEntidade) body.entidade = filtroEntidade;
            const res = await api.post('/mapeamentos/reconciliar', body);
            setSuccessMsg(`Reconciliação concluída: ${res.data?.reconciliados ?? 0} mapeamento(s) reconciliado(s).`);
            setTimeout(() => setSuccessMsg(''), 6000);
            await loadData();
        } catch (err) {
            setError('Erro ao reconciliar: ' + (err.response?.data?.detail || err.message));
        } finally {
            setReconciliando(false);
        }
    };

    const integradorOptions = [];
    resumo.forEach(r => {
        if (r.id_integrador !== undefined && r.id_integrador !== null && !integradorOptions.some(o => o.id === r.id_integrador)) {
            integradorOptions.push({ id: r.id_integrador, nome: r.nome_integrador || `Integrador #${r.id_integrador}` });
        }
    });
    const entidadeOptions = [...new Set(resumo.map(r => r.entidade).filter(Boolean))];

    return (
        <div className="space-y-6 animate-fade-in pb-20">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/60 p-6 rounded-2xl border border-slate-800 backdrop-blur-md">
                <div>
                    <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-3">
                        <Link2 className="text-indigo-400" size={28} />
                        Gestão Mapeamentos
                    </h1>
                    <p className="text-slate-400 text-sm mt-1">
                        Fila de revisão do de-para de integração (tabela <code>integracao_mapeamentos</code>): vincule IDs externos a registros canônicos, crie novos ou ignore duplicidades.
                    </p>
                </div>

                <div className="flex gap-2">
                    <Button onClick={loadData} variant="secondary" className="flex items-center gap-2">
                        <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                        Atualizar
                    </Button>
                    <Button onClick={handleReconciliar} isLoading={reconciliando} className="bg-indigo-600 hover:bg-indigo-500 flex items-center gap-2" title="Tenta conciliar automaticamente os pendentes do escopo filtrado">
                        <Zap size={16} /> Reconciliar
                    </Button>
                </div>
            </div>

            {error && (
                <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 flex items-center gap-3 text-sm">
                    <AlertCircle size={18} />
                    {error}
                </div>
            )}

            {successMsg && (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 flex items-center gap-3 text-sm">
                    <Check size={18} />
                    {successMsg}
                </div>
            )}

            {/* Filtros */}
            <Card className="p-4 bg-slate-900/60 border border-slate-800">
                <div className="flex flex-col md:flex-row md:items-end gap-4">
                    <div className="flex items-center gap-2 text-slate-400 pb-2 md:pb-2.5">
                        <Filter size={16} className="text-indigo-400" />
                        <span className="text-xs font-bold uppercase tracking-wider">Filtros</span>
                    </div>

                    <div>
                        <label className="text-xs text-slate-400 block mb-1">Integrador:</label>
                        <select
                            value={filtroIntegrador}
                            onChange={e => setFiltroIntegrador(e.target.value)}
                            className="bg-slate-950 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 min-w-[200px]"
                        >
                            <option value="">Todos</option>
                            {integradorOptions.map(o => (
                                <option key={o.id} value={o.id}>{o.nome} (#{o.id})</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="text-xs text-slate-400 block mb-1">Entidade:</label>
                        <select
                            value={filtroEntidade}
                            onChange={e => setFiltroEntidade(e.target.value)}
                            className="bg-slate-950 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 min-w-[200px]"
                        >
                            <option value="">Todas</option>
                            {entidadeOptions.map(ent => (
                                <option key={ent} value={ent}>{ent}</option>
                            ))}
                        </select>
                    </div>

                    {(filtroIntegrador || filtroEntidade) && (
                        <Button variant="ghost" size="sm" onClick={() => { setFiltroIntegrador(''); setFiltroEntidade(''); }} className="text-xs mb-0.5">
                            Limpar filtros
                        </Button>
                    )}
                </div>
            </Card>

            {/* Resumo por (Integrador, Entidade) */}
            <div className="space-y-3">
                <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                    <Zap className="text-indigo-400" size={16} />
                    Resumo da Fila (clique num card para filtrar)
                </h2>
                {resumo.length === 0 ? (
                    <Card className="p-6 text-center text-slate-500 text-sm bg-slate-900/60 border-slate-800">
                        Nenhum resumo disponível para os filtros selecionados.
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {resumo.map(r => (
                            <Card
                                key={`${r.id_integrador}-${r.entidade}`}
                                onClick={() => {
                                    setFiltroIntegrador(r.id_integrador !== undefined && r.id_integrador !== null ? String(r.id_integrador) : '');
                                    setFiltroEntidade(r.entidade || '');
                                }}
                                className="p-4 border border-slate-800 bg-slate-900/60 hover:border-indigo-500/40 transition-all cursor-pointer space-y-3"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="font-bold text-sm text-slate-100 truncate">{r.nome_integrador || `Integrador #${r.id_integrador}`}</h3>
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 font-semibold shrink-0">
                                        {r.entidade || '—'}
                                    </span>
                                </div>
                                <div className="grid grid-cols-3 gap-2 text-center">
                                    <div className="bg-slate-950/60 rounded-lg p-2 border border-slate-800">
                                        <div className="text-lg font-bold text-amber-400">{r.pendentes ?? 0}</div>
                                        <div className="text-[10px] text-slate-400 uppercase tracking-wider">Pendentes</div>
                                    </div>
                                    <div className="bg-slate-950/60 rounded-lg p-2 border border-slate-800">
                                        <div className="text-lg font-bold text-red-400">{r.conflitos ?? 0}</div>
                                        <div className="text-[10px] text-slate-400 uppercase tracking-wider">Conflitos</div>
                                    </div>
                                    <div className="bg-slate-950/60 rounded-lg p-2 border border-slate-800">
                                        <div className="text-lg font-bold text-emerald-400">{r.ativos ?? 0}</div>
                                        <div className="text-[10px] text-slate-400 uppercase tracking-wider">Ativos</div>
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>
                )}
            </div>

            {/* Tabela de Pendentes */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
                <div className="p-5 bg-slate-950/60 border-b border-slate-800">
                    <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2.5">
                        <Link2 className="text-indigo-400" size={22} />
                        Mapeamentos Pendentes de Revisão ({mapeamentos.length})
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                        Cada linha é um registro externo aguardando vínculo com um canônico. Selecione linhas para ações em lote.
                    </p>
                </div>

                {/* Barra de Ações em Lote */}
                {selectedIds.length > 0 && (
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 bg-indigo-500/10 border-b border-indigo-500/20">
                        <span className="text-xs font-semibold text-indigo-300">
                            {selectedIds.length} mapeamento(s) selecionado(s)
                        </span>
                        <div className="flex gap-2">
                            <Button
                                size="sm"
                                onClick={handleAbrirLote}
                                disabled={bulkLoading}
                                className="bg-indigo-600 hover:bg-indigo-500 text-xs flex items-center gap-1.5"
                            >
                                <Link2 size={14} /> Vincular em lote
                            </Button>
                            <Button
                                size="sm"
                                variant="danger"
                                onClick={handleIgnorarLote}
                                isLoading={bulkLoading}
                                className="text-xs flex items-center gap-1.5"
                            >
                                <EyeOff size={14} /> Ignorar em lote
                            </Button>
                        </div>
                    </div>
                )}

                <div className="overflow-x-auto">
                    {loading ? (
                        <div className="p-12 flex justify-center items-center text-slate-400 gap-3">
                            <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                            <span>Carregando mapeamentos...</span>
                        </div>
                    ) : (
                        <table className="w-full text-xs text-left text-slate-300">
                            <thead className="text-[10px] text-slate-400 uppercase bg-slate-950/80 border-b border-slate-800 tracking-wider">
                                <tr>
                                    <th className="px-4 py-3">
                                        <input
                                            type="checkbox"
                                            checked={mapeamentos.length > 0 && selectedIds.length === mapeamentos.length}
                                            onChange={toggleSelecionarTodos}
                                            className="rounded border-slate-700 text-indigo-600 focus:ring-0 bg-slate-900 w-4 h-4 cursor-pointer"
                                        />
                                    </th>
                                    <th className="px-4 py-3">Entidade</th>
                                    <th className="px-4 py-3">ID Externo</th>
                                    <th className="px-4 py-3">Nome Externo (Portal)</th>
                                    <th className="px-4 py-3">Tenant</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3">Criado em</th>
                                    <th className="px-4 py-3 text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/60">
                                {mapeamentos.length > 0 ? (
                                    mapeamentos.map(m => (
                                        <tr key={m.id} className="hover:bg-slate-800/30 transition-colors">
                                            <td className="px-4 py-3">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedIds.includes(m.id)}
                                                    onChange={() => toggleSelecao(m.id)}
                                                    className="rounded border-slate-700 text-indigo-600 focus:ring-0 bg-slate-900 w-4 h-4 cursor-pointer"
                                                />
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 font-semibold">
                                                    {m.entidade || '—'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 font-mono text-slate-200">{m.id_externo || '—'}</td>
                                            <td className="px-4 py-3 text-slate-200 font-medium">{m.nome_externo || '—'}</td>
                                            <td className="px-4 py-3 text-slate-300">{m.user_id ? `User #${m.user_id}` : '—'}</td>
                                            <td className="px-4 py-3">
                                                <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold border ${getStatusBadgeClass(m.status)}`}>
                                                    {m.status || '—'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-slate-400">{formatarData(m.criado_em)}</td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    <Button
                                                        size="sm"
                                                        onClick={() => handleAbrirVincular(m)}
                                                        disabled={bulkLoading}
                                                        className="text-[11px] px-2 py-1 bg-indigo-600 hover:bg-indigo-500 flex items-center gap-1"
                                                    >
                                                        <Link2 size={12} /> Vincular
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        onClick={() => handleAbrirCriar(m)}
                                                        disabled={bulkLoading}
                                                        className="text-[11px] px-2 py-1 flex items-center gap-1"
                                                    >
                                                        <Plus size={12} /> Criar e vincular
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        onClick={() => handleIgnorar(m)}
                                                        isLoading={rowBusyId === m.id}
                                                        disabled={bulkLoading}
                                                        className="text-[11px] px-2 py-1 flex items-center gap-1 border border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                                                    >
                                                        <EyeOff size={12} /> Ignorar
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={8} className="px-6 py-10 text-center text-slate-500">
                                            Nenhum mapeamento pendente para os filtros selecionados.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            {/* Modal Vincular */}
            {vincularTarget && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <Card className="w-full max-w-lg p-6 bg-slate-900 border border-slate-800 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2">
                                <Link2 className="text-indigo-400" size={20} />
                                Vincular Mapeamento #{vincularTarget.id}
                            </h3>
                            <button type="button" onClick={() => setVincularTarget(null)} className="text-slate-500 hover:text-slate-200 transition-colors">
                                <X size={18} />
                            </button>
                        </div>

                        <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3 text-xs space-y-1">
                            <div className="text-slate-300"><span className="text-slate-500">Entidade:</span> {vincularTarget.entidade || '—'}</div>
                            <div className="text-slate-300"><span className="text-slate-500">ID Externo:</span> <span className="font-mono">{vincularTarget.id_externo || '—'}</span></div>
                            <div className="text-slate-300"><span className="text-slate-500">Nome Externo (portal):</span> <span className="text-slate-100 font-medium">{vincularTarget.nome_externo || '—'}</span></div>
                        </div>

                        {vincularErro && (
                            <div className="bg-red-950/80 border border-red-800 text-red-300 p-3 rounded-lg text-xs flex items-center gap-2">
                                <AlertCircle size={14} /> {vincularErro}
                            </div>
                        )}

                        <div>
                            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-2">Sugestões</label>
                            {sugestoesLoading ? (
                                <div className="flex items-center justify-center gap-2 text-slate-400 text-xs py-4">
                                    <Loader2 size={16} className="animate-spin" /> Carregando sugestões...
                                </div>
                            ) : sugestoes.length > 0 ? (
                                <div className="space-y-2 max-h-56 overflow-y-auto">
                                    {sugestoes.map((s, idx) => (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={() => {
                                                if (s.tipo === 'criar_novo') {
                                                    const alvo = vincularTarget;
                                                    setVincularTarget(null);
                                                    setCriarTarget(alvo);
                                                    setNovoNomeInput(s.nome || alvo?.nome_externo || '');
                                                    setCriarErro('');
                                                } else if (s.id !== undefined && s.id !== null) {
                                                    setIdCanonicoInput(String(s.id));
                                                }
                                            }}
                                            className="w-full text-left p-2.5 rounded-lg border border-slate-700 bg-slate-800/60 hover:border-indigo-500/50 hover:bg-slate-800 transition-all"
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border shrink-0 ${
                                                    s.tipo === 'criar_novo'
                                                        ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                                                        : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                                                }`}>
                                                    {s.tipo === 'criar_novo' ? 'Criar novo' : 'Existente'}
                                                </span>
                                                <span className="text-xs font-semibold text-slate-100 truncate">{s.nome || '—'}</span>
                                                {s.id !== undefined && s.id !== null && (
                                                    <span className="text-[10px] font-mono text-slate-400 shrink-0">#{s.id}</span>
                                                )}
                                            </div>
                                            {s.detalhe && <div className="text-[11px] text-slate-400 mt-1">{s.detalhe}</div>}
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs text-slate-500 italic">Nenhuma sugestão disponível. Informe o ID canônico manualmente abaixo.</p>
                            )}
                        </div>

                        <form onSubmit={handleVincular} className="space-y-4 pt-3 border-t border-slate-800">
                            <div>
                                <label className="text-xs text-slate-400 block mb-1">ID Canônico:</label>
                                <input
                                    type="number"
                                    required
                                    value={idCanonicoInput}
                                    onChange={e => setIdCanonicoInput(e.target.value)}
                                    placeholder="Ex: 42"
                                    className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-lg p-2.5 w-full font-mono"
                                />
                            </div>
                            <div>
                                <label className="text-xs text-slate-400 block mb-1">Observação (opcional):</label>
                                <input
                                    type="text"
                                    value={observacaoInput}
                                    onChange={e => setObservacaoInput(e.target.value)}
                                    placeholder="Motivo do vínculo, similaridade confirmada, etc."
                                    className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-lg p-2.5 w-full"
                                />
                            </div>
                            <div className="flex justify-end gap-3 pt-2">
                                <Button type="button" variant="secondary" onClick={() => setVincularTarget(null)}>Cancelar</Button>
                                <Button type="submit" isLoading={saving} className="bg-indigo-600 hover:bg-indigo-500">Vincular</Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

            {/* Modal Criar e Vincular */}
            {criarTarget && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <Card className="w-full max-w-md p-6 bg-slate-900 border border-slate-800 space-y-4">
                        <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2">
                            <Plus className="text-indigo-400" size={20} />
                            Criar e Vincular — Mapeamento #{criarTarget.id}
                        </h3>
                        <p className="text-xs text-slate-400">
                            Cria um novo registro canônico de <span className="text-cyan-300 font-semibold">{criarTarget.entidade || '—'}</span> e vincula o ID externo <span className="font-mono text-slate-200">{criarTarget.id_externo || '—'}</span> a ele.
                        </p>

                        {criarErro && (
                            <div className="bg-red-950/80 border border-red-800 text-red-300 p-3 rounded-lg text-xs flex items-center gap-2">
                                <AlertCircle size={14} /> {criarErro}
                            </div>
                        )}

                        <form onSubmit={handleCriarEVincular} className="space-y-4">
                            <div>
                                <label className="text-xs text-slate-400 block mb-1">Nome do novo canônico:</label>
                                <input
                                    type="text"
                                    required
                                    value={novoNomeInput}
                                    onChange={e => setNovoNomeInput(e.target.value)}
                                    placeholder="Nome conforme cadastro oficial"
                                    className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-lg p-2.5 w-full"
                                />
                            </div>
                            <div className="flex justify-end gap-3 pt-2">
                                <Button type="button" variant="secondary" onClick={() => setCriarTarget(null)}>Cancelar</Button>
                                <Button type="submit" isLoading={saving} className="bg-indigo-600 hover:bg-indigo-500">Criar e vincular</Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

            {/* Modal Vínculo em Lote */}
            {showLoteModal && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <Card className="w-full max-w-md p-6 bg-slate-900 border border-slate-800 space-y-4">
                        <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2">
                            <Link2 className="text-indigo-400" size={20} />
                            Vínculo em Lote ({selectedIds.length})
                        </h3>
                        <p className="text-xs text-slate-400">
                            Todos os {selectedIds.length} mapeamento(s) selecionado(s) serão vinculados ao mesmo ID canônico, processados um por um em sequência.
                        </p>

                        {loteErro && (
                            <div className="bg-red-950/80 border border-red-800 text-red-300 p-3 rounded-lg text-xs flex items-center gap-2">
                                <AlertCircle size={14} /> {loteErro}
                            </div>
                        )}

                        <form onSubmit={handleVincularLote} className="space-y-4">
                            <div>
                                <label className="text-xs text-slate-400 block mb-1">ID Canônico (comum a todos):</label>
                                <input
                                    type="number"
                                    required
                                    value={loteIdCanonico}
                                    onChange={e => setLoteIdCanonico(e.target.value)}
                                    placeholder="Ex: 42"
                                    className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-lg p-2.5 w-full font-mono"
                                />
                            </div>
                            <div>
                                <label className="text-xs text-slate-400 block mb-1">Observação (opcional):</label>
                                <input
                                    type="text"
                                    value={loteObservacao}
                                    onChange={e => setLoteObservacao(e.target.value)}
                                    placeholder="Aplicada a todos os vínculos do lote"
                                    className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-lg p-2.5 w-full"
                                />
                            </div>
                            <div className="flex justify-end gap-3 pt-2">
                                <Button type="button" variant="secondary" onClick={() => setShowLoteModal(false)}>Cancelar</Button>
                                <Button type="submit" isLoading={bulkLoading} className="bg-indigo-600 hover:bg-indigo-500">
                                    Vincular {selectedIds.length}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}
        </div>
    );
}
