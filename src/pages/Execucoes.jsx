import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    Activity,
    CheckCircle,
    Clock,
    Layers,
    AlertTriangle,
    Download,
    X,
    Eye,
    Check,
    Info,
    ExternalLink,
} from 'lucide-react';
import api from '../services/api';
import Pagination from '../components/Pagination';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Input, Select } from '../components/ui/Input';
import { formatDate } from '../utils/formatters';
import AutorizacaoDetalheModal, { OrigemBadge } from '../components/AutorizacaoDetalheModal';

const formatBRL = (val) =>
    Number(val || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function Execucoes() {
    const location = useLocation();
    const navigate = useNavigate();

    const initialParams = useMemo(() => new URLSearchParams(location.search), [location.search]);

    const [execucoes, setExecucoes] = useState([]);
    const [kpis, setKpis] = useState({
        total_executadas: 0,
        valor_total: 0,
        com_guia: 0,
        sem_guia: 0,
        faturadas: 0,
        aguardando_lote: 0,
    });
    const [loading, setLoading] = useState(false);
    const [fetchError, setFetchError] = useState('');
    const [totalItems, setTotalItems] = useState(0);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [convenios, setConvenios] = useState([]);
    const [unidades, setUnidades] = useState([]);
    const [isExporting, setIsExporting] = useState(false);
    const [copiedId, setCopiedId] = useState(null);
    const [detalheGuia, setDetalheGuia] = useState(null);

    const [filters, setFilters] = useState({
        id_convenio: initialParams.get('id_convenio') || '',
        id_unidade: initialParams.get('id_unidade') || '',
        paciente: initialParams.get('paciente') || '',
        guia: initialParams.get('guia') || '',
        procedimento: initialParams.get('procedimento') || '',
        profissional: initialParams.get('profissional') || '',
        data_inicio: initialParams.get('data_inicio') || '',
        data_fim: initialParams.get('data_fim') || '',
        situacao_faturamento: initialParams.get('situacao_faturamento') || '',
    });

    useEffect(() => {
        const sp = new URLSearchParams(location.search);
        if ([...sp.keys()].length > 0) {
            setFilters(prev => ({
                ...prev,
                id_convenio: sp.get('id_convenio') || '',
                guia: sp.get('guia') || '',
                paciente: sp.get('paciente') || '',
                situacao_faturamento: sp.get('situacao_faturamento') || '',
            }));
            setPage(1);
        }
    }, [location.search]);

    useEffect(() => {
        api.get('/convenios/').then(res => setConvenios(res.data || [])).catch(console.error);
        api.get('/unidades/').then(res => setUnidades(res.data || [])).catch(() => {});
    }, []);

    const conveniosById = useMemo(() => {
        const m = new Map();
        for (const c of convenios) m.set(Number(c.id_convenio), c.nome);
        return m;
    }, [convenios]);

    const fetchAbortRef = useRef(null);
    const fetchSeqRef = useRef(0);

    const buildQueryParams = () => {
        const params = {};
        if (filters.id_convenio) params.id_convenio = parseInt(filters.id_convenio, 10);
        if (filters.id_unidade) params.id_unidade = parseInt(filters.id_unidade, 10);
        if (filters.paciente) params.paciente = filters.paciente;
        if (filters.guia) params.guia = filters.guia;
        if (filters.procedimento) params.procedimento = filters.procedimento;
        if (filters.profissional) params.profissional = filters.profissional;
        if (filters.data_inicio) params.data_inicio = filters.data_inicio;
        if (filters.data_fim) params.data_fim = filters.data_fim;
        if (filters.situacao_faturamento) params.situacao_faturamento = filters.situacao_faturamento;
        return params;
    };

    const fetchExecucoes = async () => {
        if (fetchAbortRef.current) fetchAbortRef.current.abort();
        const controller = new AbortController();
        fetchAbortRef.current = controller;
        const seq = ++fetchSeqRef.current;

        setLoading(true);
        setFetchError('');
        try {
            const params = {
                ...buildQueryParams(),
                limit: pageSize,
                skip: (page - 1) * pageSize,
            };
            const res = await api.get('/execucoes/', { params, signal: controller.signal });
            if (seq !== fetchSeqRef.current) return;
            setExecucoes(res.data?.data ?? []);
            setTotalItems(res.data?.total ?? 0);
            if (res.data?.kpis) {
                setKpis(res.data.kpis);
            }
        } catch (err) {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
            if (seq === fetchSeqRef.current) {
                setExecucoes([]);
                setTotalItems(0);
                setFetchError(
                    err.response?.data?.detail ||
                    err.message ||
                    'Falha ao carregar itens executados.'
                );
            }
        } finally {
            if (seq === fetchSeqRef.current) setLoading(false);
        }
    };

    useEffect(() => {
        fetchExecucoes();
        return () => {
            if (fetchAbortRef.current) fetchAbortRef.current.abort();
        };
    }, [page, pageSize, filters]);

    const handleClearFilters = () => {
        setFilters({
            id_convenio: '',
            id_unidade: '',
            paciente: '',
            guia: '',
            procedimento: '',
            profissional: '',
            data_inicio: '',
            data_fim: '',
            situacao_faturamento: '',
        });
        setPage(1);
        if (location.search) navigate('/faturamento/execucoes', { replace: true });
    };

    const handleSelectSituacao = (sit) => {
        setFilters(prev => ({
            ...prev,
            situacao_faturamento: prev.situacao_faturamento === sit ? '' : sit,
        }));
        setPage(1);
    };

    const handleExport = async () => {
        setIsExporting(true);
        try {
            const params = buildQueryParams();
            const response = await api.get('/execucoes/export', { params, responseType: 'blob' });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'execucoes_faturamento.xlsx');
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (err) {
            console.error('Erro ao exportar execuções', err);
            alert('Falha ao exportar planilha de execuções.');
        } finally {
            setIsExporting(false);
        }
    };

    const handleCopyCarteirinha = (id, num) => {
        if (!num) return;
        navigator.clipboard.writeText(num);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    return (
        <div className="space-y-6">
            <AutorizacaoDetalheModal
                isOpen={Boolean(detalheGuia)}
                onClose={() => setDetalheGuia(null)}
                tipo="autorizacao"
                registro={detalheGuia}
            />

            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
                <div>
                    <h1 className="text-2xl font-bold text-text-primary">Execuções</h1>
                    <p className="text-xs text-text-secondary mt-0.5">
                        Itens e sessões executadas — rastreabilidade completa entre atendimento realizado, guia/senha autorizada e lote de faturamento.
                    </p>
                </div>
            </div>

            {/* KPIs clicáveis */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <Card
                    onClick={() => { setFilters(f => ({ ...f, situacao_faturamento: '' })); setPage(1); }}
                    className={`flex items-center gap-3 p-4 cursor-pointer transition-all hover:scale-[1.01] border ${
                        !filters.situacao_faturamento ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'border-border'
                    }`}
                >
                    <div className="bg-indigo-500/10 p-2.5 rounded-full text-indigo-400">
                        <Activity size={20} />
                    </div>
                    <div className="min-w-0">
                        <div className="text-xs text-text-secondary font-medium">Total Executadas</div>
                        <div className="text-xl font-bold text-text-primary font-mono">{kpis.total_executadas ?? 0}</div>
                        <div className="text-[11px] text-emerald-400 font-mono truncate">{formatBRL(kpis.valor_total)}</div>
                    </div>
                </Card>

                <Card
                    onClick={() => handleSelectSituacao('com_guia')}
                    className={`flex items-center gap-3 p-4 cursor-pointer transition-all hover:scale-[1.01] border ${
                        filters.situacao_faturamento === 'com_guia' ? 'border-emerald-500 bg-emerald-500/5 ring-1 ring-emerald-500/20' : 'border-border'
                    }`}
                >
                    <div className="bg-emerald-500/10 p-2.5 rounded-full text-emerald-400">
                        <CheckCircle size={20} />
                    </div>
                    <div>
                        <div className="text-xs text-text-secondary font-medium">Com Guia / Senha</div>
                        <div className="text-xl font-bold text-emerald-400 font-mono">{kpis.com_guia ?? 0}</div>
                    </div>
                </Card>

                <Card
                    onClick={() => handleSelectSituacao('aguardando_lote')}
                    className={`flex items-center gap-3 p-4 cursor-pointer transition-all hover:scale-[1.01] border ${
                        filters.situacao_faturamento === 'aguardando_lote' ? 'border-sky-500 bg-sky-500/5 ring-1 ring-sky-500/20' : 'border-border'
                    }`}
                >
                    <div className="bg-sky-500/10 p-2.5 rounded-full text-sky-400">
                        <Clock size={20} />
                    </div>
                    <div>
                        <div className="text-xs text-text-secondary font-medium">Aguardando Lote</div>
                        <div className="text-xl font-bold text-sky-400 font-mono">{kpis.aguardando_lote ?? 0}</div>
                    </div>
                </Card>

                <Card
                    onClick={() => handleSelectSituacao('faturadas')}
                    className={`flex items-center gap-3 p-4 cursor-pointer transition-all hover:scale-[1.01] border ${
                        filters.situacao_faturamento === 'faturadas' ? 'border-cyan-500 bg-cyan-500/5 ring-1 ring-cyan-500/20' : 'border-border'
                    }`}
                >
                    <div className="bg-cyan-500/10 p-2.5 rounded-full text-cyan-400">
                        <Layers size={20} />
                    </div>
                    <div>
                        <div className="text-xs text-text-secondary font-medium">Apresentadas em Lote</div>
                        <div className="text-xl font-bold text-cyan-300 font-mono">{kpis.faturadas ?? 0}</div>
                    </div>
                </Card>

                <Card
                    onClick={() => handleSelectSituacao('sem_guia')}
                    className={`flex items-center gap-3 p-4 cursor-pointer transition-all hover:scale-[1.01] border ${
                        filters.situacao_faturamento === 'sem_guia' ? 'border-amber-500 bg-amber-500/5 ring-1 ring-amber-500/20' : 'border-border'
                    }`}
                >
                    <div className="bg-amber-500/10 p-2.5 rounded-full text-amber-400">
                        <AlertTriangle size={20} />
                    </div>
                    <div>
                        <div className="text-xs text-text-secondary font-medium">Sem Guia Vinculada</div>
                        <div className="text-xl font-bold text-amber-400 font-mono">{kpis.sem_guia ?? 0}</div>
                    </div>
                </Card>
            </div>

            <Card noPadding>
                {/* Barra de Filtros */}
                <div className="p-4 border-b border-border flex flex-col md:flex-row gap-3 items-end bg-surface/30 flex-wrap">
                    <div className="w-full md:w-44">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Convênio</label>
                        <Select
                            value={filters.id_convenio}
                            onChange={(e) => {
                                setFilters({ ...filters, id_convenio: e.target.value });
                                setPage(1);
                            }}
                        >
                            <option value="">Todos os Convênios</option>
                            {convenios.map(c => (
                                <option key={c.id_convenio} value={c.id_convenio}>{c.nome}</option>
                            ))}
                        </Select>
                    </div>

                    {unidades.length > 0 && (
                        <div className="w-full md:w-40">
                            <label className="block text-xs font-semibold text-text-secondary mb-1">Unidade</label>
                            <Select
                                value={filters.id_unidade}
                                onChange={(e) => {
                                    setFilters({ ...filters, id_unidade: e.target.value });
                                    setPage(1);
                                }}
                            >
                                <option value="">Todas</option>
                                {unidades.map(u => (
                                    <option key={u.id_unidade} value={u.id_unidade}>{u.nome}</option>
                                ))}
                            </Select>
                        </div>
                    )}

                    <div className="flex-1 min-w-[200px]">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Paciente / Carteirinha</label>
                        <Input
                            placeholder="Nome ou nº carteirinha..."
                            value={filters.paciente}
                            onChange={(e) => {
                                setFilters({ ...filters, paciente: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-40">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Guia / Senha</label>
                        <Input
                            placeholder="Nº guia ou senha..."
                            value={filters.guia}
                            onChange={(e) => {
                                setFilters({ ...filters, guia: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-44">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Procedimento</label>
                        <Input
                            placeholder="Código ou terapia..."
                            value={filters.procedimento}
                            onChange={(e) => {
                                setFilters({ ...filters, procedimento: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-44">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Profissional</label>
                        <Input
                            placeholder="Executante..."
                            value={filters.profissional}
                            onChange={(e) => {
                                setFilters({ ...filters, profissional: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Execução (de)</label>
                        <Input
                            type="date"
                            value={filters.data_inicio}
                            onChange={(e) => {
                                setFilters({ ...filters, data_inicio: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Execução (até)</label>
                        <Input
                            type="date"
                            value={filters.data_fim}
                            onChange={(e) => {
                                setFilters({ ...filters, data_fim: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-44">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Situação Faturamento</label>
                        <Select
                            value={filters.situacao_faturamento}
                            onChange={(e) => {
                                setFilters({ ...filters, situacao_faturamento: e.target.value });
                                setPage(1);
                            }}
                        >
                            <option value="">Todas</option>
                            <option value="com_guia">Com Guia / Senha</option>
                            <option value="aguardando_lote">Aguardando Lote</option>
                            <option value="faturadas">Apresentadas em Lote</option>
                            <option value="sem_guia">Sem Guia Vinculada</option>
                        </Select>
                    </div>

                    <div className="flex gap-2">
                        <Button variant="ghost" onClick={handleClearFilters}>
                            <X size={16} className="mr-1.5" /> Limpar
                        </Button>
                        <Button variant="success" onClick={handleExport} disabled={isExporting}>
                            <Download size={16} className="mr-1.5" /> {isExporting ? 'Exportando...' : 'Exportar'}
                        </Button>
                    </div>
                </div>

                {fetchError && (
                    <div className="mx-4 mt-3 p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-300 text-xs flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2">
                            <AlertTriangle size={15} className="shrink-0 text-rose-400" />
                            <span>Erro ao carregar execuções: {fetchError}</span>
                        </span>
                        <Button size="sm" variant="secondary" onClick={fetchExecucoes}>
                            Tentar novamente
                        </Button>
                    </div>
                )}

                {loading ? (
                    <div className="p-8 text-center text-text-secondary">Carregando itens executados...</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-slate-900/50 text-text-secondary text-xs uppercase tracking-wider">
                                <tr>
                                    <th className="px-4 py-3 text-left">Data / Hora</th>
                                    <th className="px-4 py-3 text-left">Paciente</th>
                                    <th className="px-4 py-3 text-left">Convênio</th>
                                    <th className="px-4 py-3 text-left">Item / Procedimento Executado</th>
                                    <th className="px-4 py-3 text-right">Valor</th>
                                    <th className="px-4 py-3 text-left">Profissional Executante</th>
                                    <th className="px-4 py-3 text-left">Autorização (Guia / Senha)</th>
                                    <th className="px-4 py-3 text-left">Situação Faturamento</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {execucoes.map((ex) => {
                                    const codProc = ex.cod_procedimento_fat || ex.cod_procedimento_aut || '—';
                                    const nomeConv = ex.nome_convenio || conveniosById.get(Number(ex.id_convenio)) || (ex.id_convenio ? `Convênio #${ex.id_convenio}` : '—');
                                    const temGuia = Boolean(ex.numero_guia && String(ex.numero_guia).trim());

                                    return (
                                        <tr key={ex.id_agendamento} className="hover:bg-slate-800/30 transition-colors">
                                            <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                                                <div className="font-mono text-slate-100 font-semibold">
                                                    {formatDate(ex.data) || '—'} {ex.hora_inicio ? `· ${ex.hora_inicio}` : ''}
                                                </div>
                                                {(ex.nome_unidade || ex.sala) && (
                                                    <div className="text-[11px] text-slate-400 truncate max-w-[170px]">
                                                        {[ex.nome_unidade, ex.sala].filter(Boolean).join(' · ')}
                                                    </div>
                                                )}
                                            </td>

                                            <td className="px-4 py-3.5 text-sm text-text-primary whitespace-nowrap">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="truncate max-w-[210px]" title={ex.nome_paciente}>
                                                        {ex.nome_paciente || '—'}
                                                    </span>
                                                    {ex.carteirinha ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCopyCarteirinha(ex.id_agendamento, ex.carteirinha)}
                                                            className="text-indigo-400 hover:text-indigo-300 shrink-0"
                                                            title={`Carteirinha: ${ex.carteirinha} (clique para copiar)`}
                                                        >
                                                            {copiedId === ex.id_agendamento ? (
                                                                <Check size={13} className="text-emerald-400" />
                                                            ) : (
                                                                <Info size={13} />
                                                            )}
                                                        </button>
                                                    ) : null}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5 text-xs text-slate-300 whitespace-nowrap">
                                                {nomeConv}
                                            </td>

                                            <td className="px-4 py-3.5 text-sm">
                                                <div className="font-mono text-xs text-cyan-300 font-semibold">{codProc}</div>
                                                <div className="text-xs text-slate-200 max-w-xs truncate" title={ex.nome_procedimento}>
                                                    {ex.nome_procedimento || 'Procedimento executado'}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5 text-right font-mono text-xs text-emerald-300 whitespace-nowrap">
                                                {formatBRL(ex.valor_procedimento)}
                                            </td>

                                            <td className="px-4 py-3.5 text-xs text-slate-200">
                                                <div className="truncate max-w-[190px]" title={ex.nome_profissional}>
                                                    {ex.nome_profissional || '—'}
                                                </div>
                                                {ex.tipo_atendimento && (
                                                    <div className="text-[10px] text-slate-500">{ex.tipo_atendimento}</div>
                                                )}
                                            </td>

                                            <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                                                {temGuia ? (
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setDetalheGuia({
                                                                    guia: ex.numero_guia,
                                                                    senha: ex.senha,
                                                                    guia_prestador: ex.guia_prestador,
                                                                    id_convenio: ex.id_convenio,
                                                                    nome_convenio: nomeConv,
                                                                    nome_paciente: ex.nome_paciente,
                                                                    carteirinha: ex.carteirinha,
                                                                    origem: ex.origem_guia,
                                                                    validade: ex.validade_guia,
                                                                    cod_procedimento_fat: ex.cod_procedimento_fat,
                                                                    cod_procedimento_aut: ex.cod_procedimento_aut,
                                                                    nome_procedimento: ex.nome_procedimento,
                                                                    status_execucao: ex.status_execucao,
                                                                })
                                                            }
                                                            className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors shrink-0"
                                                            title="Visualizar itens da guia autorizada"
                                                        >
                                                            <Eye size={14} />
                                                        </button>
                                                        <div>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="font-mono text-slate-100 bg-slate-900/50 px-1.5 py-0.5 rounded">
                                                                    {ex.numero_guia}
                                                                </span>
                                                                <OrigemBadge origem={ex.origem_guia} />
                                                            </div>
                                                            {ex.senha && (
                                                                <div className="text-[10px] font-mono text-cyan-300 mt-0.5">
                                                                    Senha: {ex.senha}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold uppercase">
                                                        Sem Guia
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                                                {ex.faturamento?.id_lote ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => navigate(`/faturamento/lotes/${ex.faturamento.id_lote}/itens`)}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 font-mono text-[11px] font-semibold transition-colors"
                                                        title="Abrir lote de faturamento"
                                                    >
                                                        <span>Lote #{ex.faturamento.numero_lote || ex.faturamento.id_lote}</span>
                                                        <ExternalLink size={11} />
                                                    </button>
                                                ) : ex.situacao_faturamento === 'faturada' ? (
                                                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 text-[10px] font-semibold uppercase">
                                                        {ex.status_execucao}
                                                    </span>
                                                ) : ex.situacao_faturamento === 'aguardando_lote' ? (
                                                    <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-semibold uppercase">
                                                        Aguardando Lote
                                                    </span>
                                                ) : (
                                                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold uppercase">
                                                        Pendente Guia
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}

                                {!fetchError && execucoes.length === 0 && (
                                    <tr>
                                        <td colSpan={8} className="px-6 py-10 text-center text-text-secondary">
                                            Nenhum item executado encontrado para os filtros selecionados.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}

                <div className="p-4 border-t border-border">
                    <Pagination
                        currentPage={page}
                        totalItems={totalItems}
                        pageSize={pageSize}
                        onPageChange={setPage}
                        onPageSizeChange={setPageSize}
                    />
                </div>
            </Card>
        </div>
    );
}
