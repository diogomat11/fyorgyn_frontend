import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import Pagination from '../components/Pagination';
import { Download, Filter, X, Calendar, Clock, Plus, Printer, Activity, CheckCircle, XCircle, ShieldCheck, ShieldAlert, ShieldOff, Check, Info, AlertTriangle, SearchCheck, Eye, Layers, Ban } from 'lucide-react';
import { formatDate, formatDateTime } from '../utils/formatters';
import { fetchAllCarteirinhas } from '../utils/fetchAllCarteirinhas';
import { abrirPdfGuiaIpasgo } from '../utils/guiaPdf';
import SearchableSelect from '../components/SearchableSelect';
import { useLocation, useNavigate } from 'react-router-dom';

// Design System
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Input, Select } from '../components/ui/Input';
import NovaSolicitacaoModal from '../components/NovaSolicitacaoModal';
import SolicitacaoObservacoesCell from '../components/SolicitacaoObservacoesCell';
import SolicitacaoTimeline from '../components/SolicitacaoTimeline';
import AutorizacaoDetalheModal, { OrigemBadge, StatusGuiaBadge } from '../components/AutorizacaoDetalheModal';

// ── TimeoutPie: indicador visual de timeout de captura (Goiânia) ──
const TIMEOUT_MINUTES = 59;

function TimeoutPie({ timestampCaptura }) {
    if (!timestampCaptura) {
        return (
            <span title="Guia não capturada" style={{ display: 'inline-flex', alignItems: 'center', cursor: 'help' }}>
                <svg width={20} height={20} viewBox="0 0 20 20">
                    <circle cx={10} cy={10} r={8} fill="none" stroke="#ef4444" strokeWidth="2" />
                </svg>
            </span>
        );
    }
    const capturedAt = new Date(timestampCaptura);
    const now = new Date();
    const elapsedMin = (now - capturedAt) / 60000;
    const remainingMin = Math.max(0, TIMEOUT_MINUTES - elapsedMin);
    const expired = elapsedMin >= TIMEOUT_MINUTES;
    const fraction = Math.min(elapsedMin / TIMEOUT_MINUTES, 1);
    let color = '#22c55e';
    if (elapsedMin >= 50) color = '#ef4444';
    else if (elapsedMin >= 40) color = '#eab308';
    const tooltip = expired ? 'Guia não capturada (timeout esgotado)' : `${Math.round(remainingMin)}min restantes`;
    const size = 20, r = 8, cx = 10, cy = 10;
    const angle = fraction * 360;
    const rad = (angle - 90) * (Math.PI / 180);
    const x = cx + r * Math.cos(rad);
    const y = cy + r * Math.sin(rad);
    const largeArc = angle > 180 ? 1 : 0;
    if (expired) {
        return (
            <span title={tooltip} style={{ display: 'inline-flex', alignItems: 'center', cursor: 'help' }}>
                <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                    <circle cx={cx} cy={cy} r={r} fill="none" stroke="#ef4444" strokeWidth="2" />
                </svg>
            </span>
        );
    }
    const pathD = angle >= 360
        ? `M ${cx},${cy - r} A ${r},${r} 0 1, 1 ${cx - 0.01},${cy - r} Z`
        : `M ${cx},${cy} L ${cx},${cy - r} A ${r},${r} 0 ${largeArc}, 1 ${x},${y} Z`;
    return (
        <span title={tooltip} style={{ display: 'inline-flex', alignItems: 'center', cursor: 'help' }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle cx={cx} cy={cy} r={r} fill="none" stroke="#334155" strokeWidth="1.5" />
                <path d={pathD} fill={color} />
            </svg>
        </span>
    );
}

// Loading Overlay Component
const ProcessingModal = ({ isOpen }) => {
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
            <div className="bg-surface p-8 rounded-xl border border-border flex flex-col items-center gap-4 max-w-sm w-full animate-bounce-in">
                <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                <div className="text-center">
                    <h3 className="text-xl font-bold text-text-primary mb-2">Exportando Guias...</h3>
                    <p className="text-text-secondary text-sm">Aguarde enquanto geramos seu arquivo Excel.</p>
                </div>
            </div>
        </div>
    );
};

// Consolidação defensiva no cliente: garante 1 linha por Solicitação / Autorização
// mesmo se houver cache transitório ou linhas irmãs na mesma página.
function consolidateGroupedRows(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const map = new Map();
    const order = [];
    for (const r of rows) {
        const rid = String(r.id ?? '');
        const gClean = String(r.guia ?? '').trim();
        const sClean = String(r.senha ?? '').trim();
        const key =
            rid.startsWith('job-') || (!gClean && !sClean)
                ? `single:${rid}`
                : `conv:${r.id_convenio ?? ''}|key:${gClean || sClean}`;

        const incomingItems =
            Array.isArray(r.itens) && r.itens.length > 0
                ? r.itens
                : [
                      {
                          id: r.id,
                          codigo_terapia: r.codigo_terapia,
                          nome_terapia: r.nome_terapia,
                          qtde_solicitada: Number(r.qtde_solicitada ?? 0),
                          sessoes_autorizadas: Number(r.sessoes_autorizadas ?? 0),
                          sessoes_realizadas: Number(r.sessoes_realizadas ?? 0),
                          saldo: Number(r.saldo ?? 0),
                          status_guia: r.status_guia,
                          data_solicitacao: r.data_solicitacao,
                          data_autorizacao: r.data_autorizacao,
                          validade: r.validade,
                      },
                  ];

        if (!map.has(key)) {
            map.set(key, {
                ...r,
                itens: [...incomingItems],
                qtd_itens: Number(r.qtd_itens || incomingItems.length || 1),
            });
            order.push(key);
        } else {
            const agg = map.get(key);
            const seenIds = new Set(agg.itens.map((it) => String(it.id ?? `${it.codigo_terapia}`)));
            for (const it of incomingItems) {
                const itKey = String(it.id ?? `${it.codigo_terapia}`);
                if (!seenIds.has(itKey)) {
                    seenIds.add(itKey);
                    agg.itens.push(it);
                    agg.qtde_solicitada = Number(agg.qtde_solicitada ?? 0) + Number(it.qtde_solicitada ?? 0);
                    agg.sessoes_autorizadas = Number(agg.sessoes_autorizadas ?? 0) + Number(it.sessoes_autorizadas ?? 0);
                }
            }
            agg.qtd_itens = agg.itens.length;
        }
    }
    return order.map((k) => map.get(k));
}

export default function BaseGuias() {
    const [guias, setGuias] = useState([]);
    const [loading, setLoading] = useState(false);
    const [fetchError, setFetchError] = useState('');
    const [totalItems, setTotalItems] = useState(0);
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(25);
    const [carteirinhas, setCarteirinhas] = useState([]);
    const [isExporting, setIsExporting] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [detalheRegistro, setDetalheRegistro] = useState(null);
    const [copiedId, setCopiedId] = useState(null);

    const handleCopyCarteirinha = (guiaId, carteirinhaNum) => {
        if (!carteirinhaNum) return;
        navigator.clipboard.writeText(carteirinhaNum);
        setCopiedId(guiaId);
        setTimeout(() => setCopiedId(null), 2000);
    };

    const location = useLocation();
    const navigate = useNavigate();

    const [stats, setStats] = useState(null);
    const statsSeqRef = useRef(0);

    const fetchStats = async () => {
        const seq = ++statsSeqRef.current;
        try {
            const params = {};
            if (filters.id_convenio) params.id_convenio = parseInt(filters.id_convenio);
            if (filters.carteirinha_id && filters.carteirinha_id !== "") {
                params.carteirinha_id = parseInt(filters.carteirinha_id);
            }
            if (filters.senha) params.senha = filters.senha;
            if (filters.codigo_terapia) params.codigo_terapia = filters.codigo_terapia;
            if (filters.guia) params.guia = filters.guia;
            if (filters.created_at_start) params.created_at_start = filters.created_at_start;
            if (filters.created_at_end) params.created_at_end = filters.created_at_end;
            if (filters.data_solicitacao_start) params.data_solicitacao_start = filters.data_solicitacao_start;
            if (filters.data_solicitacao_end) params.data_solicitacao_end = filters.data_solicitacao_end;
            if (filters.data_autorizacao_start) params.data_autorizacao_start = filters.data_autorizacao_start;
            if (filters.data_autorizacao_end) params.data_autorizacao_end = filters.data_autorizacao_end;

            const res = await api.get('/dashboard/stats', { params });
            if (seq === statsSeqRef.current) {
                setStats(res.data);
            }
        } catch (error) {
            console.error("Error fetching dashboard stats in BaseGuias", error);
        }
    };

    const navigateToTab = (tabName, statusVal = '') => {
        setFilters(f => ({ ...f, status: statusVal }));
        setPage(1);
        navigate(`/guias?aba=${tabName}`);
    };

    // Derived state from URL instead of strictly internal hook
    const searchParams = new URLSearchParams(location.search);
    const abaParam = searchParams.get('aba') || 'autorizadas';
    const activeTab = abaParam;

    const username = localStorage.getItem('username') || 'Usuário';

    const [filters, setFilters] = useState({
        created_at_start: '',
        created_at_end: '',
        data_solicitacao_start: '',
        data_solicitacao_end: '',
        data_autorizacao_start: '',
        data_autorizacao_end: '',
        guia: '',
        guia_prestador: '',
        origem: '',
        carteirinha_id: '',
        id_convenio: '',
        senha: '',
        codigo_terapia: '',
        status: ''
    });

    const [convenios, setConvenios] = useState([]);

    const [sortConfig, setSortConfig] = useState({ key: 'created_at', direction: 'desc' });

    const carteirinhasById = React.useMemo(() => {
        const map = new Map();
        for (const c of carteirinhas) {
            map.set(c.id, c);
        }
        return map;
    }, [carteirinhas]);

    const carteirinhasOptions = React.useMemo(() => {
        // Label com nome + número: o SearchableSelect filtra por label/value,
        // então incluir a carteirinha permite buscar também pelo número.
        const filtered = filters.id_convenio
            ? carteirinhas.filter(c => Number(c.id_convenio) === Number(filters.id_convenio))
            : carteirinhas;
        const mapped = filtered.map(c => ({
            value: c.id,
            label: c.paciente
                ? (c.carteirinha ? `${c.paciente} (${c.carteirinha})` : c.paciente)
                : (c.carteirinha || `Carteirinha #${c.id}`),
            id_convenio: c.id_convenio
        }));
        return [{ value: '', label: 'Todos os Pacientes' }, ...mapped];
    }, [carteirinhas, filters.id_convenio]);

    useEffect(() => {
        // Busca paginada até o total: um único GET limit=1000 cortava a lista
        // alfabeticamente e pacientes depois do corte (ex.: "YAN...") sumiam do
        // filtro e das linhas (⚠ "Sem carteirinha" falso).
        fetchAllCarteirinhas().then(setCarteirinhas).catch(console.error);

        api.get('/convenios/').then(res => {
            setConvenios(res.data);
        }).catch(console.error);
    }, []);

    // Reset de paginação e limpa dados obsoletos ao alterar aba ou rota
    useEffect(() => {
        setPage(1);
        setGuias([]);
        setTotalItems(0);
    }, [activeTab, location.pathname]);

    useEffect(() => {
        fetchGuias();
    }, [page, pageSize, filters, activeTab]);

    // Controla concorrência entre requisições: ao trocar de aba (autorizadas ->
    // solicitacoes) ou mudar filtro de paciente, cancela a requisição anterior
    // e ignora respostas obsoletas para evitar que dados antigos sobrescrevam a aba atual.
    const fetchGuiasRef = useRef(null);
    const fetchAbortRef = useRef(null);
    const fetchSeqRef = useRef(0);
    // Polling curto aberto após criar job pela célula de observações
    // (justificativa OP15 / reimportação OP11): o job leva ~20-60s para
    // atualizar o status via webhook e a lista não tem polling próprio.
    const autoRefreshRef = useRef(null);
    useEffect(() => () => {
        if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
        if (fetchAbortRef.current) fetchAbortRef.current.abort();
    }, []);

    const handleJobCreated = () => {
        fetchStats();
        if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
        let ticks = 0;
        autoRefreshRef.current = setInterval(() => {
            ticks += 1;
            if (fetchGuiasRef.current) fetchGuiasRef.current(true);
            if (ticks >= 12) { // ~2 min de re-checagens silenciosas
                clearInterval(autoRefreshRef.current);
                autoRefreshRef.current = null;
            }
        }, 10000);
    };


    const fetchGuias = async (silent = false) => {
        if (fetchAbortRef.current) {
            fetchAbortRef.current.abort();
        }
        const controller = new AbortController();
        fetchAbortRef.current = controller;
        const reqSeq = ++fetchSeqRef.current;

        if (!silent) {
            setLoading(true);
            setFetchError('');
        }
        try {
            const params = {
                limit: pageSize,
                skip: (page - 1) * pageSize,
                aba: activeTab, // manda a aba pro backend
                agrupar: true,  // 1 linha por Solicitação / 1 linha por Guia-Senha Autorizada
            };

            if (filters.status) params.status = filters.status;
            if (filters.senha) params.senha = filters.senha;
            if (filters.codigo_terapia) params.codigo_terapia = filters.codigo_terapia;
            if (filters.guia) params.guia = filters.guia;
            if (filters.guia_prestador) params.guia_prestador = filters.guia_prestador;
            if (filters.origem) params.origem = filters.origem;
            if (filters.created_at_start) params.created_at_start = filters.created_at_start;
            if (filters.created_at_end) params.created_at_end = filters.created_at_end;
            if (activeTab === 'solicitacoes') {
                if (filters.data_solicitacao_start) params.data_solicitacao_start = filters.data_solicitacao_start;
                if (filters.data_solicitacao_end) params.data_solicitacao_end = filters.data_solicitacao_end;
            }
            if (activeTab === 'autorizadas') {
                if (filters.data_autorizacao_start) params.data_autorizacao_start = filters.data_autorizacao_start;
                if (filters.data_autorizacao_end) params.data_autorizacao_end = filters.data_autorizacao_end;
            }
            if (filters.carteirinha_id && filters.carteirinha_id !== "") {
                params.carteirinha_id = parseInt(filters.carteirinha_id);
            }
            if (filters.id_convenio) {
                params.id_convenio = parseInt(filters.id_convenio);
            }

            const res = await api.get('/guias/', { params, signal: controller.signal });
            if (reqSeq !== fetchSeqRef.current) return;

            if (res.data.data) {
                setGuias(consolidateGroupedRows(res.data.data));
                setTotalItems(res.data.total);
            } else {
                const consolidated = consolidateGroupedRows(res.data);
                setGuias(consolidated);
                setTotalItems(consolidated.length);
            }
            fetchStats();
        } catch (error) {
            if (error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED') {
                return;
            }
            console.error("Error fetching guias", error);
            if (reqSeq === fetchSeqRef.current) {
                setGuias([]);
                setTotalItems(0);
                setFetchError(error.response?.data?.detail || error.message || 'Falha ao carregar guias/solicitações.');
            }
        } finally {
            if (!silent && reqSeq === fetchSeqRef.current) {
                setLoading(false);
            }
        }
    };
    fetchGuiasRef.current = fetchGuias;

    const handleSort = (key) => {
        let direction = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const sortedGuias = React.useMemo(() => {
        if (!guias) return [];
        let sortableItems = [...guias];
        if (sortConfig.key) {
            sortableItems.sort((a, b) => {
                const va = a[sortConfig.key] ?? '';
                const vb = b[sortConfig.key] ?? '';
                if (va < vb) {
                    return sortConfig.direction === 'asc' ? -1 : 1;
                }
                if (va > vb) {
                    return sortConfig.direction === 'asc' ? 1 : -1;
                }
                return 0;
            });
        }
        return sortableItems;
    }, [guias, sortConfig]);

    // ── Cancelar solicitações no portal IPASGO (OP24) ──────────────────────────
    const [selecionadas, setSelecionadas] = useState([]);
    const [cancelandoLote, setCancelandoLote] = useState(false);

    // Cancelável = solicitação do IPASGO que o portal ainda não marcou Cancelada
    const solicitacaoCancelavel = (g) => activeTab === 'solicitacoes'
        && g.id_convenio === 6
        && !(g.status_guia || g.status_solicitacao || '').toLowerCase().includes('cancelad');

    const solicitacoesCancelaveisVisiveis = React.useMemo(
        () => sortedGuias.filter(solicitacaoCancelavel),
        [sortedGuias, activeTab]
    );

    const toggleSelecao = (id) => {
        setSelecionadas(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    };

    const toggleSelecionarTodas = () => {
        const alvos = solicitacoesCancelaveisVisiveis.map(g => g.id);
        const todas = alvos.length > 0 && alvos.every(id => selecionadas.includes(id));
        setSelecionadas(todas ? [] : alvos);
    };

    const solicitarCancelamento = async (ids, aba = 'solicitacoes') => {
        if (cancelandoLote) return;
        setCancelandoLote(true);
        try {
            const url = aba === 'autorizadas' ? '/guias/autorizadas/cancelar' : '/guias/solicitacoes/cancelar';
            const res = await api.post(url, { ids });
            const r = res.data || {};
            const partes = [`${r.criados ?? 0} cancelamento(s) na fila`];
            if (r.ja_canceladas) partes.push(`${r.ja_canceladas} já cancelada(s) no portal`);
            if (r.ja_na_fila) partes.push(`${r.ja_na_fila} já estava(m) na fila`);
            if (r.sem_execucao) partes.push(`${r.sem_execucao} sem execução (regra da aba Autorizadas)`);
            if ((r.ignoradas || []).length) partes.push(`${r.ignoradas.length} ignorada(s)`);
            window.alert(`Enviado para cancelamento no portal IPASGO:\n${partes.join(' · ')}.\n\nO status vira 'Cancelado' quando o portal confirmar (acompanhe em Importações).`);
            setSelecionadas([]);
            handleJobCreated();
        } catch (e) {
            window.alert('Erro ao solicitar cancelamento: ' + (e.response?.data?.detail || e.message));
        } finally {
            setCancelandoLote(false);
        }
    };

    const handleCancelarSelecionadas = () => {
        const alvo = sortedGuias.filter(g => selecionadas.includes(g.id) && solicitacaoCancelavel(g));
        if (!alvo.length) return;
        const guiasTxt = alvo.map(g => g.guia).filter(Boolean).slice(0, 10).join(', ');
        const confirmar = window.confirm(
            `Cancelar ${alvo.length} solicitação(ões) NO PORTAL IPASGO?\n\n` +
            `Guias: ${guiasTxt}${alvo.length > 10 ? ' …' : ''}\n\n` +
            `Será criado 1 job OP24 por guia (com confirmação do portal). Esta ação não pode ser desfeita.`
        );
        if (confirmar) solicitarCancelamento(alvo.map(g => g.id));
    };

    const handleClearFilters = () => {
        setFilters({
            created_at_start: '',
            created_at_end: '',
            data_solicitacao_start: '',
            data_solicitacao_end: '',
            data_autorizacao_start: '',
            data_autorizacao_end: '',
            guia: '',
            guia_prestador: '',
            origem: '',
            carteirinha_id: '',
            id_convenio: '',
            senha: '',
            codigo_terapia: '',
            status: ''
        });
        setPage(1);
    };

    const handleExport = async () => {
        setIsExporting(true);
        try {
            const params = { aba: activeTab };
            if (filters.created_at_start) params.created_at_start = filters.created_at_start;
            if (filters.created_at_end) params.created_at_end = filters.created_at_end;
            if (activeTab === 'solicitacoes') {
                if (filters.data_solicitacao_start) params.data_solicitacao_start = filters.data_solicitacao_start;
                if (filters.data_solicitacao_end) params.data_solicitacao_end = filters.data_solicitacao_end;
            }
            if (activeTab === 'autorizadas') {
                if (filters.data_autorizacao_start) params.data_autorizacao_start = filters.data_autorizacao_start;
                if (filters.data_autorizacao_end) params.data_autorizacao_end = filters.data_autorizacao_end;
            }
            if (filters.guia) params.guia = filters.guia;
            if (filters.guia_prestador) params.guia_prestador = filters.guia_prestador;
            if (filters.origem) params.origem = filters.origem;
            if (filters.carteirinha_id) params.carteirinha_id = filters.carteirinha_id;
            if (filters.id_convenio) params.id_convenio = filters.id_convenio;
            if (filters.status) params.status = filters.status;
            if (filters.senha) params.senha = filters.senha;
            if (filters.codigo_terapia) params.codigo_terapia = filters.codigo_terapia;

            const response = await api.get('/guias/export', {
                params,
                responseType: 'blob',
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'guias_exportadas.xlsx');
            document.body.appendChild(link);
            link.click();
        } catch (error) {
            console.error("Download failed", error);
            alert("Erro ao exportar");
        } finally {
            setIsExporting(false);
        }
    };

    const handlePrint = async (guia) => {
        // IPASGO: abre o PDF oficial da guia (baixado do portal pela OP12 e
        // armazenado na hub) em nova aba, para o usuário imprimir na própria
        // impressora — não cria job. Guia sem senha não tem PDF armazenado
        // (regra da importação): o aviso orienta em vez de mandar importar de novo.
        if (guia.id_convenio === 6) {
            await abrirPdfGuiaIpasgo(guia.guia, { temSenha: Boolean(guia.senha) });
            return;
        }

        if (!window.confirm(`Deseja solicitar a impressão da guia ${guia.guia}?`)) return;

        try {
            await api.post('/jobs/', {
                type: 'single',
                carteirinha_ids: guia.carteirinha_id ? [guia.carteirinha_id] : null,
                id_convenio: guia.id_convenio,
                rotina: '5',
                params: JSON.stringify({
                    numero_guia: guia.guia,
                    guia: guia.guia,
                    GuiaPrestador: guia.guia_prestador || guia.guia,
                    numero_copias: 1
                })
            });
            alert(`Job de impressão para a guia ${guia.guia} criado com sucesso!`);
        } catch (error) {
            console.error("Erro ao criar job de impressão", error);
            alert("Falha ao solicitar impressão.");
        }
    };

    return (
        <div className="space-y-6">
            <ProcessingModal isOpen={isExporting} />
            <NovaSolicitacaoModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSuccess={() => fetchGuias()}
            />
            <AutorizacaoDetalheModal
                isOpen={Boolean(detalheRegistro)}
                onClose={() => setDetalheRegistro(null)}
                tipo={activeTab === 'solicitacoes' ? 'solicitacao' : 'autorizacao'}
                registro={detalheRegistro}
            />

            <div className="flex flex-col gap-2 border-b border-border pb-4">
                <div className="flex justify-between items-center w-full flex-wrap gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-text-primary">
                            {activeTab === 'solicitacoes' ? 'Solicitações' : 'Autorizações'}
                        </h1>
                        <p className="text-xs text-text-secondary mt-0.5">
                            {activeTab === 'solicitacoes'
                                ? 'Listagem consolidada por solicitação — clique no ícone de visualização para consultar os itens solicitados.'
                                : 'Guias e senhas autorizadas — clique no ícone de visualização para consultar os itens da guia (procedimento, quantidades e status).'}
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        {activeTab === 'autorizadas' && (
                            <Button
                                onClick={() => navigate('/autorizacoes/itens')}
                                variant="secondary"
                            >
                                <Layers size={16} className="mr-2" /> Autorização Itens
                            </Button>
                        )}
                        {activeTab === 'solicitacoes' && (
                            <Button onClick={() => setIsModalOpen(true)} variant="primary" className="shadow-lg shadow-primary/20">
                                <Plus size={16} className="mr-2" /> Nova Solicitação
                            </Button>
                        )}
                    </div>
                </div>

                <div className="flex gap-4 mt-2">
                    <button
                        onClick={() => { handleClearFilters(); navigate('/guias?aba=solicitacoes'); }}
                        className={`pb-2 px-1 text-sm font-medium transition-colors border-b-2 ${activeTab === 'solicitacoes' ? 'border-primary text-primary' : 'border-transparent text-text-secondary hover:text-text-primary hover:border-border'}`}
                    >
                        Solicitações
                    </button>
                    <button
                        onClick={() => { handleClearFilters(); navigate('/guias?aba=autorizadas'); }}
                        className={`pb-2 px-1 text-sm font-medium transition-colors border-b-2 ${activeTab === 'autorizadas' ? 'border-primary text-primary' : 'border-transparent text-text-secondary hover:text-text-primary hover:border-border'}`}
                    >
                        Autorizações
                    </button>
                </div>
            </div>

            {/* Stats Summary Cards — ordem do workflow de faturamento:
                Pendentes → Em análise → Negados → Cancelados → Autorizados → Total Geral */}
            {stats && (
                <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
                    <Card
                        className={`flex items-center gap-3 p-4 cursor-pointer transition-all duration-200 hover:scale-[1.02] hover:bg-slate-800/40 border ${
                            activeTab === 'solicitacoes' && filters.status === 'Pendente' ? 'border-amber-500 bg-amber-500/5 ring-1 ring-amber-500/20' : 'border-border'
                        }`}
                        onClick={() => navigateToTab('solicitacoes', 'Pendente')}
                    >
                        <div className="bg-amber-500/10 p-2 rounded-full text-amber-400">
                            <Clock size={20} />
                        </div>
                        <div>
                            <div className="text-xs text-text-secondary font-medium">Pendentes</div>
                            <div className="text-xl font-bold text-text-primary">{stats.overview?.guias_status?.pendentes ?? 0}</div>
                        </div>
                    </Card>

                    <Card
                        className={`flex items-center gap-3 p-4 cursor-pointer transition-all duration-200 hover:scale-[1.02] hover:bg-slate-800/40 border ${
                            activeTab === 'solicitacoes' && filters.status === 'Em análise' ? 'border-sky-500 bg-sky-500/5 ring-1 ring-sky-500/20' : 'border-border'
                        }`}
                        onClick={() => navigateToTab('solicitacoes', 'Em análise')}
                    >
                        <div className="bg-sky-500/10 p-2 rounded-full text-sky-400">
                            <SearchCheck size={20} />
                        </div>
                        <div>
                            <div className="text-xs text-text-secondary font-medium">Em análise</div>
                            <div className="text-xl font-bold text-text-primary">{stats.overview?.guias_status?.em_analise ?? 0}</div>
                        </div>
                    </Card>

                    <Card
                        className={`flex items-center gap-3 p-4 cursor-pointer transition-all duration-200 hover:scale-[1.02] hover:bg-slate-800/40 border ${
                            activeTab === 'solicitacoes' && filters.status === 'Negado' ? 'border-rose-500 bg-rose-500/5 ring-1 ring-rose-500/20' : 'border-border'
                        }`}
                        onClick={() => navigateToTab('solicitacoes', 'Negado')}
                    >
                        <div className="bg-rose-500/10 p-2 rounded-full text-rose-400">
                            <XCircle size={20} />
                        </div>
                        <div>
                            <div className="text-xs text-text-secondary font-medium">Negados</div>
                            <div className="text-xl font-bold text-text-primary">{stats.overview?.guias_status?.negadas ?? 0}</div>
                        </div>
                    </Card>

                    <Card
                        className={`flex items-center gap-3 p-4 cursor-pointer transition-all duration-200 hover:scale-[1.02] hover:bg-slate-800/40 border ${
                            activeTab === 'solicitacoes' && filters.status === 'Cancelado' ? 'border-slate-500 bg-slate-500/5 ring-1 ring-slate-500/20' : 'border-border'
                        }`}
                        onClick={() => navigateToTab('solicitacoes', 'Cancelado')}
                    >
                        <div className="bg-slate-500/10 p-2 rounded-full text-slate-400">
                            <X size={20} />
                        </div>
                        <div>
                            <div className="text-xs text-text-secondary font-medium">Cancelados</div>
                            <div className="text-xl font-bold text-text-primary">{stats.overview?.guias_status?.canceladas ?? 0}</div>
                        </div>
                    </Card>

                    <Card
                        className={`flex items-center gap-3 p-4 cursor-pointer transition-all duration-200 hover:scale-[1.02] hover:bg-slate-800/40 border ${
                            activeTab === 'autorizadas' && !filters.status ? 'border-emerald-500 bg-emerald-500/5 ring-1 ring-emerald-500/20' : 'border-border'
                        }`}
                        onClick={() => navigateToTab('autorizadas', '')}
                    >
                        <div className="bg-emerald-500/10 p-2 rounded-full text-emerald-400">
                            <CheckCircle size={20} />
                        </div>
                        <div>
                            <div className="text-xs text-text-secondary font-medium">Autorizados</div>
                            <div className="text-xl font-bold text-text-primary">{stats.overview?.guias_status?.autorizadas ?? 0}</div>
                        </div>
                    </Card>

                    <Card
                        className={`flex items-center gap-3 p-4 cursor-pointer transition-all duration-200 hover:scale-[1.02] hover:bg-slate-800/40 border ${
                            activeTab === 'solicitacoes' && !filters.status ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'border-border'
                        }`}
                        onClick={() => navigateToTab('solicitacoes', '')}
                    >
                        <div className="bg-indigo-500/10 p-2 rounded-full text-indigo-400">
                            <Activity size={20} />
                        </div>
                        <div>
                            <div className="text-xs text-text-secondary font-medium">Total Geral</div>
                            <div className="text-xl font-bold text-text-primary">{stats.overview?.guias_status?.total ?? 0}</div>
                        </div>
                    </Card>
                </div>
            )}

            <Card noPadding>
                <div className="p-4 border-b border-border flex flex-col md:flex-row gap-4 items-end bg-surface/30 flex-wrap">
                    <div className="flex-1 w-full md:w-auto min-w-[200px]">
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
                    <div className="flex-1 w-full md:w-auto min-w-[250px]">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Paciente / Carteirinha</label>
                        <SearchableSelect
                            options={carteirinhasOptions}
                            value={filters.carteirinha_id}
                            onChange={(val) => {
                                setFilters({ ...filters, carteirinha_id: val });
                                setPage(1);
                            }}
                            placeholder={filters.id_convenio ? "Selecione o Paciente..." : "Selecione o convênio primeiro"}
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Nº Guia Operadora</label>
                        <Input
                            type="text"
                            placeholder="Nº operadora..."
                            value={filters.guia}
                            onChange={e => {
                                setFilters({ ...filters, guia: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Nº Guia Prestador</label>
                        <Input
                            type="text"
                            placeholder="Nº prestador..."
                            value={filters.guia_prestador}
                            onChange={e => {
                                setFilters({ ...filters, guia_prestador: e.target.value });
                                setPage(1);
                            }}
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Senha</label>
                        <Input
                            value={filters.senha}
                            onChange={e => {
                                setFilters({ ...filters, senha: e.target.value });
                                setPage(1);
                            }}
                            placeholder="Filtrar..."
                        />
                    </div>

                    <div className="w-full md:w-36">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Origem TISS</label>
                        <Select
                            value={filters.origem}
                            onChange={e => {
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
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Código Terapia</label>
                        <Input
                            value={filters.codigo_terapia}
                            onChange={e => {
                                setFilters({ ...filters, codigo_terapia: e.target.value });
                                setPage(1);
                            }}
                            placeholder="Filtrar..."
                        />
                    </div>

                    <div className="w-full md:w-40">
                        <label className="block text-xs font-semibold text-text-secondary mb-1">Status</label>
                        <Select
                            value={filters.status}
                            onChange={e => {
                                setFilters({ ...filters, status: e.target.value });
                                setPage(1);
                            }}
                        >
                            <option value="">Todos</option>
                            {activeTab === 'autorizadas' ? (
                                <>
                                    <option value="Autorizado">Autorizado</option>
                                    <option value="Parcialmente autorizada">Parcialmente Autorizada</option>
                                </>
                            ) : (
                                <>
                                    <option value="Pendente">Pendente</option>
                                    <option value="Em análise">Em análise</option>
                                    <option value="Negado">Negado</option>
                                    <option value="Cancelado">Cancelado</option>
                                    <option value="Aguardando">Aguardando Documentação</option>
                                </>
                            )}
                        </Select>
                    </div>

                    {activeTab === 'solicitacoes' && (
                        <>
                            <div className="w-full md:w-40">
                                <label className="block text-xs font-semibold text-text-secondary mb-1">Data Solicit. (de)</label>
                                <Input
                                    type="date"
                                    value={filters.data_solicitacao_start}
                                    onChange={e => {
                                        setFilters({ ...filters, data_solicitacao_start: e.target.value });
                                        setPage(1);
                                    }}
                                />
                            </div>
                            <div className="w-full md:w-40">
                                <label className="block text-xs font-semibold text-text-secondary mb-1">Data Solicit. (até)</label>
                                <Input
                                    type="date"
                                    value={filters.data_solicitacao_end}
                                    onChange={e => {
                                        setFilters({ ...filters, data_solicitacao_end: e.target.value });
                                        setPage(1);
                                    }}
                                />
                            </div>
                        </>
                    )}

                    {activeTab === 'autorizadas' && (
                        <>
                            <div className="w-full md:w-40">
                                <label className="block text-xs font-semibold text-text-secondary mb-1">Data Autoriz. (de)</label>
                                <Input
                                    type="date"
                                    value={filters.data_autorizacao_start}
                                    onChange={e => {
                                        setFilters({ ...filters, data_autorizacao_start: e.target.value });
                                        setPage(1);
                                    }}
                                />
                            </div>
                            <div className="w-full md:w-40">
                                <label className="block text-xs font-semibold text-text-secondary mb-1">Data Autoriz. (até)</label>
                                <Input
                                    type="date"
                                    value={filters.data_autorizacao_end}
                                    onChange={e => {
                                        setFilters({ ...filters, data_autorizacao_end: e.target.value });
                                        setPage(1);
                                    }}
                                />
                            </div>
                        </>
                    )}

                    <div className="flex gap-2">
                        <Button variant="ghost" onClick={handleClearFilters} className="text-text-secondary hover:text-text-primary">
                            <X size={16} className="mr-2" /> Limpar
                        </Button>
                        <Button onClick={handleExport} variant="success">
                            <Download size={16} className="mr-2" /> Exportar
                        </Button>
                    </div>
                </div>

                {fetchError && (
                    <div className="mx-4 mt-3 p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-300 text-xs flex items-center justify-between gap-3" role="alert">
                        <span className="flex items-center gap-2">
                            <AlertTriangle size={15} className="shrink-0 text-rose-400" />
                            <span>Erro ao carregar registros: {fetchError}</span>
                        </span>
                        <Button size="sm" variant="secondary" onClick={() => fetchGuias()}>
                            Tentar novamente
                        </Button>
                    </div>
                )}

                {activeTab === 'solicitacoes' && selecionadas.length > 0 && (
                    <div className="mx-4 mt-3 p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs flex items-center justify-between gap-3" role="alert">
                        <span className="text-rose-200 font-medium">
                            {selecionadas.length} solicitação(ões) selecionada(s) para cancelar no portal IPASGO
                        </span>
                        <div className="flex items-center gap-2">
                            <Button size="sm" variant="ghost" onClick={() => setSelecionadas([])}>Limpar</Button>
                            <Button size="sm" variant="danger" onClick={handleCancelarSelecionadas} isLoading={cancelandoLote}>
                                <Ban size={14} className="mr-1.5" /> Cancelar selecionadas
                            </Button>
                        </div>
                    </div>
                )}

                {loading ? <div className="p-8 text-center text-text-secondary">Carregando...</div> : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-slate-900/50 text-text-secondary text-xs uppercase tracking-wider">
                                <tr>
                                    {activeTab === 'solicitacoes' && (
                                        <th className="px-2 py-3 w-8 text-center">
                                            {solicitacoesCancelaveisVisiveis.length > 0 && (
                                                <input
                                                    type="checkbox"
                                                    className="w-4 h-4 accent-indigo-500 cursor-pointer"
                                                    title="Selecionar todas as solicitações canceláveis visíveis"
                                                    checked={solicitacoesCancelaveisVisiveis.length > 0
                                                        && solicitacoesCancelaveisVisiveis.every(g => selecionadas.includes(g.id))}
                                                    onChange={toggleSelecionarTodas}
                                                />
                                            )}
                                        </th>
                                    )}
                                    <th className="px-4 py-3 text-left">Ações</th>
                                    <th onClick={() => handleSort('created_at')} className="px-6 py-3 text-left cursor-pointer hover:text-primary">
                                        Data Import {sortConfig.key === 'created_at' && (sortConfig.direction === 'asc' ? '▲' : '▼')}
                                    </th>
                                    <th className="px-6 py-3 text-left">Paciente</th>
                                    <th onClick={() => handleSort('guia')} className="px-6 py-3 text-left cursor-pointer hover:text-primary">
                                        {activeTab === 'solicitacoes' ? 'Solicitação / Origem' : 'Guia / Origem'} {sortConfig.key === 'guia' && (sortConfig.direction === 'asc' ? '▲' : '▼')}
                                    </th>
                                    {activeTab === 'solicitacoes' ? (
                                        <th onClick={() => handleSort('data_solicitacao')} className="px-6 py-3 text-left cursor-pointer hover:text-primary">
                                            Data Solicit. {sortConfig.key === 'data_solicitacao' && (sortConfig.direction === 'asc' ? '▲' : '▼')}
                                        </th>
                                    ) : (
                                        <th onClick={() => handleSort('data_autorizacao')} className="px-6 py-3 text-left cursor-pointer hover:text-primary">
                                            Data Autoriz. {sortConfig.key === 'data_autorizacao' && (sortConfig.direction === 'asc' ? '▲' : '▼')}
                                        </th>
                                    )}
                                    <th className="px-6 py-3 text-left">Senha</th>
                                    {activeTab === 'autorizadas' && (
                                        <th onClick={() => handleSort('validade')} className="px-6 py-3 text-left cursor-pointer hover:text-primary">
                                            Validade {sortConfig.key === 'validade' && (sortConfig.direction === 'asc' ? '▲' : '▼')}
                                        </th>
                                    )}
                                    <th className="px-6 py-3 text-left">Status {sortConfig.key === 'status_guia' && (sortConfig.direction === 'asc' ? '▲' : '▼')}</th>
                                    <th className="px-6 py-3 text-left">
                                        {activeTab === 'solicitacoes' ? 'Itens da Solicitação' : 'Itens da Guia'}
                                    </th>
                                    {activeTab === 'autorizadas' && <th className="px-6 py-3 text-left">Realizadas</th>}
                                    <th className="px-6 py-3 text-left">
                                        {activeTab === 'solicitacoes' ? 'Qtde Solicitada' : 'Solicitado / Autorizado'}
                                    </th>
                                    {activeTab === 'autorizadas' && (
                                        <>
                                            <th onClick={() => handleSort('saldo')} className="px-6 py-3 text-left cursor-pointer hover:text-primary">
                                                Saldo {sortConfig.key === 'saldo' && (sortConfig.direction === 'asc' ? '▲' : '▼')}
                                            </th>
                                            <th className="px-6 py-3 text-left">Validação</th>
                                        </>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {sortedGuias.map(g => {
                                    const paciente = carteirinhasById.get(g.carteirinha_id);
                                    const statusUpper = g.status_guia?.toUpperCase() || '';
                                    const isSuccessStatus = statusUpper.includes('AUTORIZAD') || statusUpper.includes('LIBERAD');
                                    return (
                                        <tr key={g.id} className="hover:bg-slate-800/30 transition-colors">
                                            {activeTab === 'solicitacoes' && (
                                                <td className="px-2 py-4 text-center">
                                                    {solicitacaoCancelavel(g) && (
                                                        <input
                                                            type="checkbox"
                                                            className="w-4 h-4 accent-indigo-500 cursor-pointer"
                                                            checked={selecionadas.includes(g.id)}
                                                            onChange={() => toggleSelecao(g.id)}
                                                        />
                                                    )}
                                                </td>
                                            )}
                                            <td className="px-4 py-4 text-sm text-text-secondary whitespace-nowrap">
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        onClick={() => setDetalheRegistro(g)}
                                                        className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                                                        title={activeTab === 'solicitacoes' ? 'Visualizar itens da solicitação' : 'Visualizar itens da guia'}
                                                    >
                                                        <Eye size={16} />
                                                    </button>
                                                    {activeTab === 'autorizadas' && (g.guia || g.senha) && (
                                                        <button
                                                            onClick={() => {
                                                                const qs = new URLSearchParams();
                                                                if (g.guia) qs.set('guia', g.guia);
                                                                else if (g.senha) qs.set('senha', g.senha);
                                                                if (g.id_convenio) qs.set('id_convenio', String(g.id_convenio));
                                                                navigate(`/autorizacoes/itens?${qs.toString()}`);
                                                            }}
                                                            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-indigo-300 transition-colors"
                                                            title="Abrir na página Autorização Itens"
                                                        >
                                                            <Layers size={15} />
                                                        </button>
                                                    )}
                                                    {activeTab === 'autorizadas' && isSuccessStatus && (
                                                        <button
                                                            onClick={() => handlePrint(g)}
                                                            className="p-1.5 rounded-lg hover:bg-slate-800 hover:text-primary transition-colors"
                                                            title="Imprimir Guia"
                                                        >
                                                            <Printer size={16} />
                                                        </button>
                                                    )}
                                                    {activeTab === 'solicitacoes' && (g.id_convenio === 6 || g.id_convenio === 16) && (
                                                        <SolicitacaoObservacoesCell
                                                            solicitacao={g}
                                                            onJobCreated={handleJobCreated}
                                                        />
                                                    )}
                                                    {activeTab === 'solicitacoes' && solicitacaoCancelavel(g) && (
                                                        <button
                                                            onClick={() => {
                                                                if (window.confirm(`Cancelar a solicitação da guia ${g.guia} NO PORTAL IPASGO?\n\nSerá criado 1 job OP24 com confirmação do portal. Esta ação não pode ser desfeita.`)) {
                                                                    solicitarCancelamento([g.id], 'solicitacoes');
                                                                }
                                                            }}
                                                            className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-400/70 hover:text-rose-300 transition-colors"
                                                            title="Cancelar solicitação no portal IPASGO (OP24)"
                                                        >
                                                            <Ban size={15} />
                                                        </button>
                                                    )}
                                                    {activeTab === 'autorizadas' && g.id_convenio === 6
                                                        && Number(g.sessoes_realizadas) > 0
                                                        && !(g.status_guia || '').toLowerCase().includes('cancelad') && (
                                                        <button
                                                            onClick={() => {
                                                                const n = Number(g.sessoes_realizadas) || 0;
                                                                if (window.confirm(
                                                                    `Cancelar a GUIA AUTORIZADA ${g.guia} no portal IPASGO?\n\n` +
                                                                    `Ela possui ${n} execução(ões) registrada(s) no hub.\n` +
                                                                    `Se o portal recusar (ex.: guia em lote faturado), o job ficará com erro e a guia segue intacta.`
                                                                )) {
                                                                    solicitarCancelamento([g.id], 'autorizadas');
                                                                }
                                                            }}
                                                            className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-400/70 hover:text-rose-300 transition-colors"
                                                            title="Cancelar guia no portal IPASGO — só guias com execução (OP24)"
                                                        >
                                                            <Ban size={15} />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-text-secondary whitespace-nowrap">{formatDateTime(g.created_at)}</td>
                                            <td className="px-6 py-4 text-sm text-text-primary whitespace-nowrap">
                                                {(() => {
                                                    // Fonte primária: carteirinha_numero devolvido pelo backend
                                                    // (join por carteirinha_id na própria query de guias/solicitações).
                                                    // O lookup local em `carteirinhas` é só fallback — dependia de uma
                                                    // lista truncada e exibia ⚠ "Sem carteirinha cadastrada" para
                                                    // pacientes que TEM carteirinha (ex.: YAN LOURENCO GOMES).
                                                    const numCarteirinha = g.carteirinha_numero || paciente?.carteirinha || g.carteirinha || g.carteirinha_num;
                                                    return (
                                                        <div className="flex items-center gap-1.5 relative group">
                                                            <span>{g.nome_paciente || '—'}</span>
                                                            {numCarteirinha && String(numCarteirinha).trim() !== '' ? (
                                                                <div 
                                                                    className="relative cursor-pointer shrink-0"
                                                                    onClick={() => handleCopyCarteirinha(g.id, numCarteirinha)}
                                                                    title="Clique para copiar carteirinha"
                                                                >
                                                                    {copiedId === g.id ? (
                                                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                                                    ) : (
                                                                        <Info className="w-3.5 h-3.5 text-indigo-400 hover:text-indigo-300 transition-colors" />
                                                                    )}
                                                                    <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover:block bg-slate-950 text-slate-200 text-[10px] font-mono px-2 py-1 rounded shadow-xl border border-slate-700 whitespace-nowrap z-30">
                                                                        {copiedId === g.id ? "Copiado!" : `Carteirinha: ${numCarteirinha} (Clique para copiar)`}
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <div className="relative cursor-help shrink-0">
                                                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                                                                    <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover:block bg-amber-950/90 text-amber-200 text-[10px] px-2 py-1 rounded shadow-xl border border-amber-600/50 whitespace-nowrap z-30 font-medium">
                                                                        Sem carteirinha cadastrada
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </td>
                                            <td className="px-6 py-4 text-sm text-text-secondary whitespace-nowrap">
                                                <div className="flex items-center gap-2">
                                                    {/* Linha do tempo: tempo sem resposta do convênio (Em análise / Pendentes) */}
                                                    {activeTab === 'solicitacoes' && (
                                                        <SolicitacaoTimeline solicitacao={g} />
                                                    )}
                                                    {(g.id_convenio === 3 || g.id_convenio === 21 || g.timeout_captura) ? (
                                                        <TimeoutPie timestampCaptura={g.timestamp_captura} />
                                                    ) : (g.id_convenio === 2 || g.id_integrador === 2) ? (
                                                        g.timestamp_captura ? (
                                                            <span title={`Guia Capturada em ${formatDateTime(g.timestamp_captura)}`} className="inline-flex items-center text-emerald-400 cursor-help">
                                                                <CheckCircle size={17} className="text-emerald-400" />
                                                            </span>
                                                        ) : (
                                                            <span title="Guia não capturada no portal" className="inline-flex items-center text-rose-400 cursor-help">
                                                                <XCircle size={17} className="text-rose-400/80" />
                                                            </span>
                                                        )
                                                    ) : (
                                                        <span className="text-slate-600 font-mono" title="Captura não aplicável para este convênio">—</span>
                                                    )}
                                                    {/* Identificadores distintos da guia (plano E7): nº operadora,
                                                        nº do prestador (visível quando distinto) e guia principal/senha. */}
                                                    <div className="relative group/marker flex flex-col">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="font-mono bg-slate-900/30 rounded px-2 py-1 inline-block cursor-help">
                                                                {g.guia || '—'}
                                                            </span>
                                                            <OrigemBadge origem={g.origem} />
                                                        </div>
                                                        {g.guia_prestador && String(g.guia_prestador) !== String(g.guia) && (
                                                            <span className="text-[10px] font-mono text-slate-500 pl-1 mt-0.5">
                                                                Prest: {g.guia_prestador}
                                                            </span>
                                                        )}
                                                        {g.guia_principal && (
                                                            <span className="text-[10px] font-mono text-indigo-400/80 pl-1">
                                                                Princ: {g.guia_principal}
                                                            </span>
                                                        )}
                                                        <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover/marker:block bg-slate-950 text-slate-200 text-[10px] font-mono px-2.5 py-1.5 rounded shadow-xl border border-slate-700 whitespace-nowrap z-30 text-left">
                                                            <div><span className="text-slate-500">Nº Operadora:</span> {g.guia || '—'}</div>
                                                            <div><span className="text-slate-500">Nº Prestador:</span> {g.guia_prestador || '—'}</div>
                                                            <div><span className="text-slate-500">Senha:</span> {g.senha || '—'}</div>
                                                            {g.guia_principal && (
                                                                <div><span className="text-slate-500">Guia Principal:</span> {g.guia_principal}</div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            {activeTab === 'solicitacoes' ? (
                                                <td className="px-6 py-4 text-sm text-text-secondary whitespace-nowrap">{formatDate(g.data_solicitacao)}</td>
                                            ) : (
                                                <td className="px-6 py-4 text-sm text-text-secondary whitespace-nowrap">
                                                    {['NEGADO', 'CANCELADO'].includes(statusUpper) || statusUpper.includes('ESTUDO') ? '-' : formatDate(g.data_autorizacao)}
                                                </td>
                                            )}
                                            <td className="px-6 py-4 text-sm text-text-secondary whitespace-nowrap">{g.senha}</td>
                                            {activeTab === 'autorizadas' && (
                                                <td className="px-6 py-4 text-sm text-text-secondary whitespace-nowrap">{formatDate(g.validade)}</td>
                                            )}
                                            <td className="px-6 py-4 text-sm text-text-secondary whitespace-nowrap">
                                                <StatusGuiaBadge
                                                    status={g.status_guia}
                                                    autorizacaoStatus={g.autorizacao_status}
                                                    qtdeSolicitada={g.qtde_solicitada}
                                                    sessoesAutorizadas={g.sessoes_autorizadas}
                                                />
                                            </td>
                                            <td className="px-6 py-4 text-sm whitespace-nowrap">
                                                {(() => {
                                                    const qtdItens = Number(g.qtd_itens || (Array.isArray(g.itens) ? g.itens.length : 1) || 1);
                                                    const isMulti = qtdItens > 1;
                                                    return (
                                                        <button
                                                            onClick={() => setDetalheRegistro(g)}
                                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors ${
                                                                isMulti
                                                                    ? 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-500/40 text-indigo-300 hover:text-indigo-200'
                                                                    : 'bg-slate-800/80 hover:bg-primary/15 border-slate-700 hover:border-primary/40 text-slate-200 hover:text-primary'
                                                            }`}
                                                            title={activeTab === 'solicitacoes' ? 'Clique para visualizar os itens da solicitação' : 'Clique para visualizar os itens da guia'}
                                                        >
                                                            <Eye size={13} className={isMulti ? 'text-indigo-300 shrink-0' : 'text-primary shrink-0'} />
                                                            <span>{qtdItens} {qtdItens === 1 ? 'item' : 'itens'}</span>
                                                        </button>
                                                    );
                                                })()}
                                            </td>
                                            {activeTab === 'autorizadas' && (
                                                <td className="px-6 py-4 text-sm text-text-secondary whitespace-nowrap font-mono">{g.sessoes_realizadas ?? 0}</td>
                                            )}
                                            <td className="px-6 py-4 text-sm text-text-secondary whitespace-nowrap">
                                                {(() => {
                                                    const qtSol = Number(g.qtde_solicitada ?? 0);
                                                    const qtAut = Number(g.sessoes_autorizadas ?? 0);
                                                    if (activeTab === 'solicitacoes') {
                                                        return (
                                                            <span className="text-slate-200 font-bold font-mono" title="Total de sessões solicitadas na solicitação">
                                                                {qtSol}
                                                            </span>
                                                        );
                                                    }
                                                    const isParcialItem = qtSol > 0 && qtAut > 0 && qtAut < qtSol;
                                                    return (
                                                        <div className="flex gap-2 items-center">
                                                            <span className="text-slate-400 font-mono" title="Total solicitado na guia">{qtSol}</span>
                                                            <span className="text-slate-600">/</span>
                                                            <span
                                                                className={`font-bold font-mono ${isParcialItem ? 'text-amber-300' : qtAut > 0 ? 'text-emerald-400' : 'text-slate-400'}`}
                                                                title="Total autorizado na guia"
                                                            >
                                                                {qtAut}
                                                            </span>
                                                            {isParcialItem && (
                                                                <span
                                                                    className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold uppercase"
                                                                    title={`Autorização parcial: ${qtAut} de ${qtSol} sessões concedidas`}
                                                                >
                                                                    Parcial
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </td>
                                            {activeTab === 'autorizadas' && (
                                                <>
                                                    <td className="px-6 py-4 text-sm text-text-secondary whitespace-nowrap">{g.saldo ?? '-'}</td>
                                                    <td className="px-6 py-4 text-sm whitespace-nowrap">
                                                        {(() => {
                                                            // valida_prestador pode vir como objeto completo {tipo_json, guias}
                                                            // ou como dict simplificado por guia {Vinculo_prestador, codigo_procedimento}.
                                                            const vp = g.valida_prestador;
                                                            // Forma simplificada (uma guia = uma linha de base_guias)
                                                            if (vp && typeof vp === 'object' && vp.Vinculo_prestador) {
                                                                if (vp.Vinculo_prestador === 'Guia Válida') {
                                                                    return (
                                                                        <span className="text-emerald-400" title="Guia Válida">
                                                                            <ShieldCheck size={18} />
                                                                        </span>
                                                                    );
                                                                }
                                                                return (
                                                                    <span className="text-amber-400" title={vp.Vinculo_prestador}>
                                                                        <ShieldAlert size={18} />
                                                                    </span>
                                                                );
                                                            }
                                                            // Forma agregada {tipo_json, guias} - usa tipo_json como indicador
                                                            if (vp && vp.tipo_json === 'All Sucess') {
                                                                return (
                                                                    <span className="text-emerald-400" title="Todas as guias válidas">
                                                                        <ShieldCheck size={18} />
                                                                    </span>
                                                                );
                                                            }
                                                            if (vp && vp.tipo_json === 'Thered') {
                                                                return (
                                                                    <span className="text-amber-400" title="Possui guias bloqueadas">
                                                                        <ShieldAlert size={18} />
                                                                    </span>
                                                                );
                                                            }
                                                            // Sem informacao de validacao
                                                            return (
                                                                <span className="text-red-400" title="Sem informação de validação">
                                                                    <ShieldOff size={18} />
                                                                </span>
                                                            );
                                                        })()}
                                                    </td>
                                                </>
                                            )}
                                        </tr>
                                    );
                                })}
                                {!fetchError && sortedGuias.length === 0 && (
                                    <tr>
                                        <td colSpan={activeTab === 'autorizadas' ? 12 : 8} className="px-6 py-10 text-center text-text-secondary">
                                            {activeTab === 'solicitacoes'
                                                ? 'Nenhuma solicitação encontrada para os filtros selecionados.'
                                                : 'Nenhuma guia autorizada encontrada para os filtros selecionados.'}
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
