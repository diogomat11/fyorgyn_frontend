import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    Eye,
    Download,
    X,
    Layers,
    CheckCircle,
    Activity,
    ArrowLeft,
    Check,
    Info,
    AlertTriangle,
    Clock,
} from 'lucide-react';
import api from '../services/api';
import Pagination from '../components/Pagination';
import SearchableSelect from '../components/SearchableSelect';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Input, Select } from '../components/ui/Input';
import { formatDate } from '../utils/formatters';
import { fetchAllCarteirinhas } from '../utils/fetchAllCarteirinhas';
import AutorizacaoDetalheModal, { OrigemBadge, StatusGuiaBadge } from '../components/AutorizacaoDetalheModal';

export default function AutorizacaoItens() {
    const location = useLocation();
    const navigate = useNavigate();

    const initialParams = useMemo(() => new URLSearchParams(location.search), [location.search]);

    const [itens, setItens] = useState([]);
    const [loading, setLoading] = useState(false);
    const [fetchError, setFetchError] = useState('');
    const [totalItems, setTotalItems] = useState(0);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [convenios, setConvenios] = useState([]);
    const [carteirinhas, setCarteirinhas] = useState([]);
    const [isExporting, setIsExporting] = useState(false);
    const [copiedId, setCopiedId] = useState(null);
    const [detalheRegistro, setDetalheRegistro] = useState(null);

    const [filters, setFilters] = useState({
        id_convenio: initialParams.get('id_convenio') || '',
        carteirinha_id: initialParams.get('carteirinha_id') || '',
        guia: initialParams.get('guia') || '',
        guia_prestador: initialParams.get('guia_prestador') || '',
        senha: initialParams.get('senha') || '',
        codigo_terapia: initialParams.get('codigo_terapia') || '',
        origem: initialParams.get('origem') || '',
        status: initialParams.get('status') || '',
        data_autorizacao_start: initialParams.get('data_autorizacao_start') || '',
        data_autorizacao_end: initialParams.get('data_autorizacao_end') || '',
    });

    // Sincroniza filtros caso navegue via link externo com query string
    useEffect(() => {
        const sp = new URLSearchParams(location.search);
        if ([...sp.keys()].length > 0) {
            setFilters(prev => ({
                ...prev,
                id_convenio: sp.get('id_convenio') || '',
                guia: sp.get('guia') || '',
                senha: sp.get('senha') || '',
                codigo_terapia: sp.get('codigo_terapia') || '',
            }));
            setPage(1);
        }
    }, [location.search]);

    useEffect(() => {
        fetchAllCarteirinhas().then(setCarteirinhas).catch(console.error);
        api.get('/convenios/').then(res => setConvenios(res.data || [])).catch(console.error);
    }, []);

    const conveniosById = useMemo(() => {
        const m = new Map();
        for (const c of convenios) m.set(Number(c.id_convenio), c.nome);
        return m;
    }, [convenios]);

    const carteirinhasOptions = useMemo(() => {
        const filtered = filters.id_convenio
            ? carteirinhas.filter(c => Number(c.id_convenio) === Number(filters.id_convenio))
            : carteirinhas;
        const mapped = filtered.map(c => ({
            value: c.id,
            label: c.paciente
                ? (c.carteirinha ? `${c.paciente} (${c.carteirinha})` : c.paciente)
                : (c.carteirinha || `Carteirinha #${c.id}`),
        }));
        return [{ value: '', label: 'Todos os Pacientes' }, ...mapped];
    }, [carteirinhas, filters.id_convenio]);

    const fetchAbortRef = useRef(null);
    const fetchSeqRef = useRef(0);

    const fetchItens = async () => {
        if (fetchAbortRef.current) fetchAbortRef.current.abort();
        const controller = new AbortController();
        fetchAbortRef.current = controller;
        const seq = ++fetchSeqRef.current;

        setLoading(true);
        setFetchError('');
        try {
            const params = {
                aba: 'autorizadas',
                agrupar: false, // 1 linha por Item da Senha/Guia Autorizada
                limit: pageSize,
                skip: (page - 1) * pageSize,
            };
            if (filters.id_convenio) params.id_convenio = parseInt(filters.id_convenio, 10);
            if (filters.carteirinha_id) params.carteirinha_id = parseInt(filters.carteirinha_id, 10);
            if (filters.guia) params.guia = filters.guia;
            if (filters.guia_prestador) params.guia_prestador = filters.guia_prestador;
            if (filters.senha) params.senha = filters.senha;
            if (filters.codigo_terapia) params.codigo_terapia = filters.codigo_terapia;
            if (filters.origem) params.origem = filters.origem;
            if (filters.status) params.status = filters.status;
            if (filters.data_autorizacao_start) params.data_autorizacao_start = filters.data_autorizacao_start;
            if (filters.data_autorizacao_end) params.data_autorizacao_end = filters.data_autorizacao_end;

            const res = await api.get('/guias/', { params, signal: controller.signal });
            if (seq !== fetchSeqRef.current) return;
            const rows = res.data?.data ?? res.data ?? [];
            setItens(rows);
            setTotalItems(res.data?.total ?? rows.length);
        } catch (err) {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
            if (seq === fetchSeqRef.current) {
                setItens([]);
                setTotalItems(0);
                setFetchError(err.response?.data?.detail || err.message || 'Falha ao carregar itens autorizados.');
            }
        } finally {
            if (seq === fetchSeqRef.current) setLoading(false);
        }
    };

    useEffect(() => {
        fetchItens();
        return () => {
            if (fetchAbortRef.current) fetchAbortRef.current.abort();
        };
    }, [page, pageSize, filters]);

    const handleClearFilters = () => {
        setFilters({
            id_convenio: '',
            carteirinha_id: '',
            guia: '',
            guia_prestador: '',
            senha: '',
            codigo_terapia: '',
            origem: '',
            status: '',
            data_autorizacao_start: '',
            data_autorizacao_end: '',
        });
        setPage(1);
        if (location.search) navigate('/autorizacoes/itens', { replace: true });
    };

    const handleExport = async () => {
        setIsExporting(true);
        try {
            const params = { aba: 'autorizadas' };
            if (filters.id_convenio) params.id_convenio = filters.id_convenio;
            if (filters.carteirinha_id) params.carteirinha_id = filters.carteirinha_id;
            if (filters.guia) params.guia = filters.guia;
            if (filters.guia_prestador) params.guia_prestador = filters.guia_prestador;
            if (filters.senha) params.senha = filters.senha;
            if (filters.codigo_terapia) params.codigo_terapia = filters.codigo_terapia;
            if (filters.origem) params.origem = filters.origem;
            if (filters.status) params.status = filters.status;
            if (filters.data_autorizacao_start) params.data_autorizacao_start = filters.data_autorizacao_start;
            if (filters.data_autorizacao_end) params.data_autorizacao_end = filters.data_autorizacao_end;

            const response = await api.get('/guias/export', { params, responseType: 'blob' });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'autorizacao_itens.xlsx');
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (err) {
            console.error('Erro ao exportar itens autorizados', err);
            alert('Falha ao exportar planilha de itens autorizados.');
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

    const pageSummary = useMemo(() => {
        let sol = 0, aut = 0, exec = 0, saldo = 0;
        for (const it of itens) {
            sol += Number(it.qtde_solicitada || 0);
            aut += Number(it.sessoes_autorizadas || 0);
            exec += Number(it.sessoes_realizadas || 0);
            saldo += Number(it.saldo || 0);
        }
        return { sol, aut, exec, saldo };
    }, [itens]);

    return (
        <div className="space-y-6">
            <AutorizacaoDetalheModal
                isOpen={Boolean(detalheRegistro)}
                onClose={() => setDetalheRegistro(null)}
                tipo="autorizacao"
                registro={detalheRegistro}
            />

            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
                <div>
                    <h1 className="text-2xl font-bold text-text-primary">Autorização Itens</h1>
                    <p className="text-xs text-text-secondary mt-0.5">
                        Itens individuais das guias e senhas autorizadas — procedimento, quantidades concedidas, sessões executadas e saldo.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="secondary" onClick={() => navigate('/guias?aba=autorizadas')}>
                        <ArrowLeft size={16} className="mr-2" /> Ver Autorizações (Guias/Senhas)
                    </Button>
                </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card className="flex items-center gap-3 p-4 border border-border">
                    <div className="bg-indigo-500/10 p-2.5 rounded-full text-indigo-400">
                        <Layers size={20} />
                    </div>
                    <div>
                        <div className="text-xs text-text-secondary font-medium">Total de Itens Autorizados</div>
                        <div className="text-xl font-bold text-text-primary font-mono">{totalItems}</div>
                    </div>
                </Card>

                <Card className="flex items-center gap-3 p-4 border border-border">
                    <div className="bg-emerald-500/10 p-2.5 rounded-full text-emerald-400">
                        <CheckCircle size={20} />
                    </div>
                    <div>
                        <div className="text-xs text-text-secondary font-medium">Autorizadas (página)</div>
                        <div className="text-xl font-bold text-emerald-400 font-mono">
                            {pageSummary.aut} <span className="text-xs text-slate-500 font-normal">/ {pageSummary.sol} solic.</span>
                        </div>
                    </div>
                </Card>

                <Card className="flex items-center gap-3 p-4 border border-border">
                    <div className="bg-sky-500/10 p-2.5 rounded-full text-sky-400">
                        <Activity size={20} />
                    </div>
                    <div>
                        <div className="text-xs text-text-secondary font-medium">Executadas (página)</div>
                        <div className="text-xl font-bold text-sky-400 font-mono">{pageSummary.exec}</div>
                    </div>
                </Card>

                <Card className="flex items-center gap-3 p-4 border border-border">
                    <div className="bg-amber-500/10 p-2.5 rounded-full text-amber-400">
                        <Clock size={20} />
                    </div>
                    <div>
                        <div className="text-xs text-text-secondary font-medium">Saldo Disponível (página)</div>
                        <div className={`text-xl font-bold font-mono ${pageSummary.saldo > 0 ? 'text-emerald-400' : 'text-slate-300'}`}>
                            {pageSummary.saldo}
                        </div>
                    </div>
                </Card>
            </div>

            <Card noPadding>
                {/* Filtros */}
                <div className="p-4 border-b border-border flex flex-col md:flex-row gap-3 items-end bg-surface/30 flex-wrap">
                    <div className="w-full md:w-48">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Convênio</label>
                        <Select
                            value={filters.id_convenio}
                            onChange={(e) => {
                                setFilters({ ...filters, id_convenio: e.target.value, carteirinha_id: '' });
                                setPage(1);
                            }}
                        >
                            <option value="">Todos os Convênios</option>
                            {convenios.map(c => (
                                <option key={c.id_convenio} value={c.id_convenio}>{c.nome}</option>
                            ))}
                        </Select>
                    </div>

                    <div className="flex-1 min-w-[230px]">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Paciente / Carteirinha</label>
                        <SearchableSelect
                            options={carteirinhasOptions}
                            value={filters.carteirinha_id}
                            onChange={(val) => {
                                setFilters({ ...filters, carteirinha_id: val });
                                setPage(1);
                            }}
                            placeholder="Filtrar paciente ou carteirinha..."
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Nº Guia Operadora</label>
                        <Input
                            placeholder="Nº operadora..."
                            value={filters.guia}
                            onChange={(e) => {
                                setFilters({ ...filters, guia: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Nº Guia Prestador</label>
                        <Input
                            placeholder="Nº prestador..."
                            value={filters.guia_prestador}
                            onChange={(e) => {
                                setFilters({ ...filters, guia_prestador: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Senha</label>
                        <Input
                            placeholder="Senha..."
                            value={filters.senha}
                            onChange={(e) => {
                                setFilters({ ...filters, senha: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-44">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Procedimento / Código</label>
                        <Input
                            placeholder="Código ou terapia..."
                            value={filters.codigo_terapia}
                            onChange={(e) => {
                                setFilters({ ...filters, codigo_terapia: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Origem TISS</label>
                        <Select
                            value={filters.origem}
                            onChange={(e) => {
                                setFilters({ ...filters, origem: e.target.value });
                                setPage(1);
                            }}
                        >
                            <option value="">Todas</option>
                            <option value="PLATAFORMA">Plataforma</option>
                            <option value="EXTERNA_PORTAL">Portal (Externa)</option>
                            <option value="IMPORTACAO">Importação</option>
                        </Select>
                    </div>

                    <div className="w-full md:w-40">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Status</label>
                        <Select
                            value={filters.status}
                            onChange={(e) => {
                                setFilters({ ...filters, status: e.target.value });
                                setPage(1);
                            }}
                        >
                            <option value="">Todos</option>
                            <option value="Autorizado">Autorizado</option>
                            <option value="Parcialmente autorizada">Parcialmente Autorizada</option>
                        </Select>
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Autoriz. (de)</label>
                        <Input
                            type="date"
                            value={filters.data_autorizacao_start}
                            onChange={(e) => {
                                setFilters({ ...filters, data_autorizacao_start: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Autoriz. (até)</label>
                        <Input
                            type="date"
                            value={filters.data_autorizacao_end}
                            onChange={(e) => {
                                setFilters({ ...filters, data_autorizacao_end: e.target.value });
                                setPage(1);
                            }}
                        />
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
                            <span>Erro ao carregar itens: {fetchError}</span>
                        </span>
                        <Button size="sm" variant="secondary" onClick={fetchItens}>
                            Tentar novamente
                        </Button>
                    </div>
                )}

                {loading ? (
                    <div className="p-8 text-center text-text-secondary">Carregando itens autorizados...</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-slate-900/50 text-text-secondary text-xs uppercase tracking-wider">
                                <tr>
                                    <th className="px-4 py-3 text-left">Ações</th>
                                    <th className="px-4 py-3 text-left">Guia / Senha</th>
                                    <th className="px-4 py-3 text-left">Convênio</th>
                                    <th className="px-4 py-3 text-left">Paciente</th>
                                    <th className="px-4 py-3 text-left">Procedimento Autorizado</th>
                                    <th className="px-4 py-3 text-right">Solicitado</th>
                                    <th className="px-4 py-3 text-right">Autorizado</th>
                                    <th className="px-4 py-3 text-right">Executadas</th>
                                    <th className="px-4 py-3 text-right">Saldo</th>
                                    <th className="px-4 py-3 text-left">Autoriz. / Validade</th>
                                    <th className="px-4 py-3 text-left">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {itens.map((it) => {
                                    const qtSol = Number(it.qtde_solicitada ?? 0);
                                    const qtAut = Number(it.sessoes_autorizadas ?? 0);
                                    const qtExec = Number(it.sessoes_realizadas ?? 0);
                                    const saldo = Number(it.saldo ?? (qtAut - qtExec));
                                    const parcial = qtSol > 0 && qtAut > 0 && qtAut < qtSol;
                                    const numCarteirinha = it.carteirinha_numero || it.codigo_beneficiario || '';

                                    return (
                                        <tr key={it.id} className="hover:bg-slate-800/30 transition-colors">
                                            <td className="px-4 py-3.5 whitespace-nowrap">
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        onClick={() => setDetalheRegistro(it)}
                                                        className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                                                        title="Visualizar guia completa e itens"
                                                    >
                                                        <Eye size={15} />
                                                    </button>
                                                    {(it.guia || it.senha) && (
                                                        <button
                                                            onClick={() => {
                                                                const qs = new URLSearchParams();
                                                                qs.set('guia', it.guia || it.senha);
                                                                if (it.id_convenio) qs.set('id_convenio', String(it.id_convenio));
                                                                navigate(`/faturamento/execucoes?${qs.toString()}`);
                                                            }}
                                                            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-sky-400 transition-colors"
                                                            title="Ver sessões executadas desta guia"
                                                        >
                                                            <Activity size={15} />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5 text-sm whitespace-nowrap">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-mono text-slate-100 bg-slate-900/50 px-2 py-0.5 rounded">
                                                        {it.guia || '—'}
                                                    </span>
                                                    <OrigemBadge origem={it.origem} />
                                                </div>
                                                {it.senha && (
                                                    <div className="text-[11px] font-mono text-cyan-300 mt-0.5">
                                                        Senha: {it.senha}
                                                    </div>
                                                )}
                                                {it.guia_prestador && String(it.guia_prestador) !== String(it.guia) && (
                                                    <div className="text-[10px] font-mono text-slate-500">
                                                        Prest: {it.guia_prestador}
                                                    </div>
                                                )}
                                            </td>

                                            <td className="px-4 py-3.5 text-xs text-slate-300 whitespace-nowrap">
                                                {conveniosById.get(Number(it.id_convenio)) || (it.id_convenio ? `Convênio #${it.id_convenio}` : '—')}
                                            </td>

                                            <td className="px-4 py-3.5 text-sm text-text-primary whitespace-nowrap">
                                                <div className="flex items-center gap-1.5 group relative">
                                                    <span>{it.nome_paciente || '—'}</span>
                                                    {numCarteirinha ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCopyCarteirinha(it.id, numCarteirinha)}
                                                            className="text-indigo-400 hover:text-indigo-300"
                                                            title={`Carteirinha: ${numCarteirinha} (clique para copiar)`}
                                                        >
                                                            {copiedId === it.id ? <Check size={13} className="text-emerald-400" /> : <Info size={13} />}
                                                        </button>
                                                    ) : null}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5 text-sm">
                                                <div className="font-mono text-xs text-cyan-300 font-semibold">{it.codigo_terapia || '—'}</div>
                                                <div className="text-xs text-slate-200 max-w-xs truncate" title={it.nome_terapia}>
                                                    {it.nome_terapia || '—'}
                                                </div>
                                            </td>

                                            <td className="px-4 py-3.5 text-right font-mono text-sm text-slate-300">
                                                {qtSol}
                                            </td>

                                            <td className="px-4 py-3.5 text-right font-mono text-sm whitespace-nowrap">
                                                <span className={`font-bold ${parcial ? 'text-amber-300' : 'text-emerald-400'}`}>
                                                    {qtAut}
                                                </span>
                                                {parcial && (
                                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold uppercase">
                                                        Parcial
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-4 py-3.5 text-right font-mono text-sm text-sky-300">
                                                {qtExec}
                                            </td>

                                            <td className={`px-4 py-3.5 text-right font-mono text-sm font-bold ${
                                                saldo > 0 ? 'text-emerald-400' : saldo < 0 ? 'text-rose-400' : 'text-slate-400'
                                            }`}>
                                                {saldo}
                                            </td>

                                            <td className="px-4 py-3.5 text-xs font-mono text-slate-300 whitespace-nowrap">
                                                <div>Aut: {formatDate(it.data_autorizacao) || '—'}</div>
                                                <div className="text-slate-400">Val: {formatDate(it.validade) || '—'}</div>
                                            </td>

                                            <td className="px-4 py-3.5 whitespace-nowrap">
                                                <StatusGuiaBadge
                                                    status={it.status_guia}
                                                    autorizacaoStatus={it.autorizacao_status}
                                                    qtdeSolicitada={qtSol}
                                                    sessoesAutorizadas={qtAut}
                                                />
                                            </td>
                                        </tr>
                                    );
                                })}

                                {!fetchError && itens.length === 0 && (
                                    <tr>
                                        <td colSpan={11} className="px-6 py-10 text-center text-text-secondary">
                                            Nenhum item de autorização encontrado para os filtros selecionados.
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
