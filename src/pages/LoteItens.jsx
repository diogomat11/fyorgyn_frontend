import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import api from '../services/api';
import tissApi from '../services/tiss';
import TissChecklistPanel from '../components/TissChecklistPanel';
import {
    Layers, ArrowLeft, RefreshCw, XCircle, CheckCircle, HelpCircle,
    Download, ToggleLeft, ToggleRight, Calendar, Send, Paperclip, Tag,
    Clock, Info, CreditCard, Link2, AlertTriangle, Search, Filter, X,
    ChevronLeft, ChevronRight, ShieldCheck, FileCode2
} from 'lucide-react';

export default function LoteItens() {
    const { id_lote } = useParams();
    const navigate = useNavigate();
    const location = useLocation();

    const [lote, setLote] = useState(null);
    const [formConfig, setFormConfig] = useState(null);
    const [tissConfigVigente, setTissConfigVigente] = useState(null);
    const [tissPainelAberto, setTissPainelAberto] = useState(() => {
        const sp = new URLSearchParams(window.location.search);
        return sp.get('tiss') === '1';
    });
    const [tissAutoRunKey, setTissAutoRunKey] = useState(0);
    const [itensLote, setItensLote] = useState([]);
    const [profissionaisAmil, setProfissionaisAmil] = useState([]);
    const [loading, setLoading] = useState(true);

    const [autoEnvio, setAutoEnvio] = useState(false);
    const [conferindoTodos, setConferindoTodos] = useState(false);
    const [removendoTodos, setRemovendoTodos] = useState(false);
    const [enviandoAmil, setEnviandoAmil] = useState(false);
    const [importandoCodigos, setImportandoCodigos] = useState(false);

    // Filtros UX/UI unificados
    const [filtroBuscaGuia, setFiltroBuscaGuia] = useState(''); // Guia/Pedido + Guia Prestador + Senha
    const [filtroPaciente, setFiltroPaciente] = useState('');
    const [filtroProfissional, setFiltroProfissional] = useState('');
    const [filtroData, setFiltroData] = useState('');
    const [filtroHorario, setFiltroHorario] = useState(''); // '', 'preenchido', 'vazio'
    const [filtroVazios, setFiltroVazios] = useState('');   // '', 'vazios', 'completos'
    const [filtroStatusConf, setFiltroStatusConf] = useState('');
    const [filtroAnexo, setFiltroAnexo] = useState('');
    const [filtroConciliacao, setFiltroConciliacao] = useState('');
    const [filtroRiscoGlosa, setFiltroRiscoGlosa] = useState(false);

    // Ordenação e edição inline de data
    const [sortField, setSortField] = useState(null);
    const [sortDirection, setSortDirection] = useState('asc');
    const [editingDateItemId, setEditingDateItemId] = useState(null);
    const [editingDateValue, setEditingDateValue] = useState('');

    // Paginação (25, 50, 100, 200 - padrão 100)
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(100);

    // Observação automática ao alterar código na AMIL (OP6)
    const DEFAULT_OBS_AMIL = 'Alterado do código de autorização preenchido automaticamente para o código de faturamento correspondente do pacote.';
    const [usarObservacaoAmil, setUsarObservacaoAmil] = useState(() => {
        const saved = localStorage.getItem('amil_usar_observacao');
        return saved === null ? true : saved === 'true';
    });
    const [observacaoAmilTexto, setObservacaoAmilTexto] = useState(() => {
        return localStorage.getItem('amil_observacao_texto') || DEFAULT_OBS_AMIL;
    });

    const toggleUsarObservacaoAmil = () => {
        setUsarObservacaoAmil(prev => {
            const next = !prev;
            localStorage.setItem('amil_usar_observacao', String(next));
            return next;
        });
    };

    const handleObservacaoTextoChange = (val) => {
        setObservacaoAmilTexto(val);
        localStorage.setItem('amil_observacao_texto', val);
    };

    const isAmilLote = lote?.id_convenio === 9;

    const loadDados = async () => {
        setLoading(true);
        try {
            const [loteRes, itensRes] = await Promise.all([
                api.get(`/lotes/${id_lote}`),
                api.get(`/lotes/${id_lote}/faturamentos?limit=10000`),
            ]);
            const loteData = loteRes.data;
            setLote(loteData);
            setItensLote(itensRes.data?.data || []);

            const extras = [
                api.get('/lotes/form-config', { params: { id_convenio: loteData.id_convenio } }).catch(() => ({ data: null })),
                tissApi.listarConfig(loteData.id_convenio).catch(() => []),
            ];
            if (loteData.id_convenio === 9) {
                extras.push(api.get('/agendamentos/profissionais?tipo=profissional').catch(() => ({ data: [] })));
            }
            const [cfgRes, tissCfgList, profRes] = await Promise.all(extras);
            setFormConfig(cfgRes?.data || null);
            const vig = (tissCfgList || []).find(c => c.vigente) || null;
            setTissConfigVigente(vig);
            if (profRes) {
                const list = Array.isArray(profRes.data) ? profRes.data : (profRes.data?.data || []);
                setProfissionaisAmil(list);
            }
        } catch (err) {
            alert(err.response?.data?.detail || 'Erro ao carregar itens do lote');
            navigate('/faturamento/lotes');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDados();
    }, [id_lote]);

    const pacientesOptions = useMemo(() => {
        const set = new Set();
        itensLote.forEach(i => {
            if (i.nome_beneficiario) set.add(i.nome_beneficiario);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [itensLote]);

    const profissionaisOptions = useMemo(() => {
        const set = new Set();
        itensLote.forEach(i => {
            if (i.profissional_nome) set.add(i.profissional_nome);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [itensLote]);

    const profissionaisAmilOpcoes = useMemo(() => {
        const opts = [];
        profissionaisAmil.forEach(p => {
            const mapa = p.codigo_amil_por_cbo && typeof p.codigo_amil_por_cbo === 'object'
                ? Object.entries(p.codigo_amil_por_cbo).filter(([c]) => String(c || '').trim())
                : [];
            if (mapa.length > 0) {
                mapa.sort(([a], [b]) => String(a).localeCompare(String(b))).forEach(([cbo, cod]) => {
                    opts.push({
                        key: `${p.id}::${cbo}`,
                        id: p.id,
                        nome: p.nome,
                        cbo: String(cbo).trim(),
                        codigo_amil: String(cod || p.codigo_amil || '').trim(),
                    });
                });
            } else {
                const cboUnico = String(p.CBO || '').trim();
                opts.push({
                    key: `${p.id}::${cboUnico}`,
                    id: p.id,
                    nome: p.nome,
                    cbo: cboUnico,
                    codigo_amil: String(p.codigo_amil || '').trim(),
                });
            }
        });
        return opts;
    }, [profissionaisAmil]);

    // Detecta Risco de Glosa: mesmo profissional alocado > 1x na mesma data + horário
    const conflitosGlosaMap = useMemo(() => {
        const counts = {};
        if (!isAmilLote) return counts;
        itensLote.forEach(it => {
            const profKey = it.id_corpo_clinico || it.profissional_nome;
            const dt = (it.dataRealizacao || '').split('T')[0];
            const hIni = (it.hora_inicio || '').trim();
            const hFim = (it.hora_fim || '').trim();
            if (profKey && dt && hIni) {
                const key = `${profKey}__${dt}__${hIni}__${hFim}`;
                counts[key] = (counts[key] || 0) + 1;
            }
        });
        return counts;
    }, [itensLote, isAmilLote]);

    // Detecta Risco de Glosa: senha da AMIL repetida em 2+ itens do lote
    const senhasDuplicadasMap = useMemo(() => {
        const map = {};
        if (!isAmilLote) return map;
        itensLote.forEach(it => {
            const senha = (it.senha || '').trim();
            if (!senha) return;
            if (!map[senha]) map[senha] = { count: 0, guias: new Set() };
            map[senha].count += 1;
            if (it.Guia) map[senha].guias.add(it.Guia);
        });
        return map;
    }, [itensLote, isAmilLote]);

    // Detecta Risco de Glosa: LINHA DUPLICADA na mesma guia — 2+ itens do
    // MESMO procedimento na MESMA data/horário (ex.: lote 309, guia 540044789
    // 2× 60102080 em 23/11 13:00 com profissionais do portal distintos).
    // Procedimentos DIFERENTES na mesma guia (guia multi-procedimento) e o
    // mesmo procedimento em dias/horas diferentes NÃO contam.
    const linhasDuplicadasMap = useMemo(() => {
        const counts = {};
        if (!isAmilLote) return counts;
        itensLote.forEach(it => {
            const guiaKey = (it.senha || '').trim() || it.Guia;
            const proc = (it.cod_procedimento_fat || '').trim();
            const dt = (it.dataRealizacao || '').split('T')[0];
            const hIni = (it.hora_inicio || '').trim();
            if (guiaKey && proc && dt && hIni) {
                const key = `${guiaKey}__${proc}__${dt}__${hIni}`;
                counts[key] = (counts[key] || 0) + 1;
            }
        });
        return counts;
    }, [itensLote, isAmilLote]);

    const getLinhaDuplicadaCount = (it) => {
        const guiaKey = (it.senha || '').trim() || it.Guia;
        const proc = (it.cod_procedimento_fat || '').trim();
        const dt = (it.dataRealizacao || '').split('T')[0];
        const hIni = (it.hora_inicio || '').trim();
        if (!guiaKey || !proc || !dt || !hIni) return 0;
        return linhasDuplicadasMap[`${guiaKey}__${proc}__${dt}__${hIni}`] || 0;
    };

    const getConflitoCount = (it) => {
        const profKey = it.id_corpo_clinico || it.profissional_nome;
        const dt = (it.dataRealizacao || '').split('T')[0];
        const hIni = (it.hora_inicio || '').trim();
        const hFim = (it.hora_fim || '').trim();
        if (!profKey || !dt || !hIni) return 0;
        return conflitosGlosaMap[`${profKey}__${dt}__${hIni}__${hFim}`] || 0;
    };

    const formatDateDisplay = (dateStr) => {
        if (!dateStr) return '-';
        const parts = dateStr.split('T')[0].split('-');
        return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
    };

    const normalizarCboGlosa = (cbo) => {
        const c = String(cbo || '').trim();
        return c === '223910' ? '223810' : c;
    };

    const getRiscosPorColuna = (it) => {
        if (!isAmilLote) {
            return { data: [], profissional: [], cbo: [], horaIni: [], horaFim: [], codFat: [], senha: [], todos: [] };
        }
        const conflito = getConflitoCount(it);
        const data = [];
        const profissional = [];
        const cbo = [];
        const horaIni = [];
        const horaFim = [];
        const codFat = [];
        const senha = [];

        const dtAtendStr = (it.dataRealizacao || '').split('T')[0];
        const dtConfStr = (it.data_confirmacao || '').split('T')[0];
        if (dtAtendStr && dtConfStr) {
            const dtAtendMs = Date.parse(`${dtAtendStr}T00:00:00Z`);
            const dtConfMs = Date.parse(`${dtConfStr}T00:00:00Z`);
            if (!Number.isNaN(dtAtendMs) && !Number.isNaN(dtConfMs) && (dtAtendMs - dtConfMs) > 72 * 3600 * 1000) {
                data.push(`Data do atendimento (${formatDateDisplay(dtAtendStr)}) > 72h após confirmação do token (${formatDateDisplay(dtConfStr)})`);
            }
        }

        if (!it.id_corpo_clinico) {
            profissional.push('Profissional não selecionado');
        }
        if (conflito > 1) {
            const msgConflito = `Profissional alocado ${conflito}x nesta data/horário`;
            profissional.push(msgConflito);
            horaIni.push(msgConflito);
            horaFim.push(msgConflito);
        }
        if (!(it.hora_inicio || '').trim()) {
            horaIni.push('Horário de início vazio');
        }
        if (!(it.hora_fim || '').trim()) {
            horaFim.push('Horário de fim vazio');
        }

        const codFatVal = (it.cod_procedimento_fat || '').trim();
        const codAutVal = (it.codigo_autorizacao || '').trim();
        const codFatTabVal = (it.codigo_faturamento_tabela || '').trim();
        if (!codFatVal) {
            codFat.push('Código de faturamento vazio');
        } else if (codFatTabVal && codFatVal !== codFatTabVal) {
            codFat.push(`Cód. Faturamento (${codFatVal}) diverge do esperado (${codFatTabVal}) para a guia`);
        } else if (codAutVal && codFatVal === codAutVal && codFatTabVal !== codAutVal) {
            codFat.push(`Cód. Faturamento igual ao de Autorização (${codFatVal})`);
        }

        const cboAtual = (it.profissional_cbo || it.portal_meta?.cbo || '').trim();
        const cboEsperado = (it.codigo_autorizacao_cbo || '').trim();
        if (it.id_corpo_clinico && !cboAtual) {
            cbo.push('Profissional sem CBO definido');
        } else if (cboEsperado && cboAtual && normalizarCboGlosa(cboAtual) !== normalizarCboGlosa(cboEsperado)) {
            cbo.push(`CBO (${cboAtual}) diverge do esperado (${cboEsperado}) para o cód. autorização ${codAutVal || '-'}`);
        }

        const senhaVal = (it.senha || '').trim();
        const infoSenha = senhaVal ? senhasDuplicadasMap[senhaVal] : null;
        if (infoSenha && infoSenha.count > 1) {
            const detalheGuias = infoSenha.guias.size > 1 ? ` em ${infoSenha.guias.size} guias` : '';
            senha.push(`Senha em duplicidade (${infoSenha.count}x neste lote${detalheGuias})`);
        }
        const linhaDuplicada = getLinhaDuplicadaCount(it);
        if (linhaDuplicada > 1) {
            senha.push(`Linha duplicada: mesmo procedimento/data/horário ${linhaDuplicada}x nesta guia`);
        }

        const todos = Array.from(new Set([...data, ...profissional, ...cbo, ...horaIni, ...horaFim, ...codFat, ...senha]));
        return { data, profissional, cbo, horaIni, horaFim, codFat, senha, todos };
    };

    const getMotivosGlosa = (it) => getRiscosPorColuna(it).todos;

    const letraParaInt = { A: '67', P: '78', R: '82' };

    const itemTemVazios = (item) => {
        if (!item.dataRealizacao) return true;
        if (isAmilLote) {
            if (!item.hora_inicio || !item.hora_fim || !item.id_corpo_clinico || !(item.cod_procedimento_fat || '').trim()) {
                return true;
            }
        }
        return !item.ValorProcedimento || Number(item.ValorProcedimento) === 0;
    };

    const hasActiveFilters = Boolean(
        filtroBuscaGuia || filtroPaciente || filtroProfissional || filtroData ||
        filtroHorario || filtroVazios || filtroStatusConf || filtroAnexo || filtroConciliacao || filtroRiscoGlosa
    );

    const clearFilters = () => {
        setFiltroBuscaGuia('');
        setFiltroPaciente('');
        setFiltroProfissional('');
        setFiltroData('');
        setFiltroHorario('');
        setFiltroVazios('');
        setFiltroStatusConf('');
        setFiltroAnexo('');
        setFiltroConciliacao('');
        setFiltroRiscoGlosa(false);
    };

    const filteredItens = useMemo(() => {
        const q = filtroBuscaGuia.trim().toLowerCase();
        return itensLote.filter(item => {
            const matchBusca = !q || (
                (item.Guia || '').toLowerCase().includes(q) ||
                (item.numero_guia_prestador || '').toLowerCase().includes(q) ||
                (item.senha || '').toLowerCase().includes(q)
            );
            const matchPaciente = !filtroPaciente || item.nome_beneficiario === filtroPaciente;
            const matchProf = !filtroProfissional
                || (filtroProfissional === '__VAZIO__'
                    ? !item.id_corpo_clinico
                    : item.profissional_nome === filtroProfissional);
            const matchData = !filtroData || (item.dataRealizacao || '').split('T')[0] === filtroData;

            const temHorario = Boolean((item.hora_inicio || '').trim() && (item.hora_fim || '').trim());
            const matchHorario = !filtroHorario
                || (filtroHorario === 'preenchido' ? temHorario : !temHorario);

            const matchVazios = !filtroVazios
                || (filtroVazios === 'vazios' ? itemTemVazios(item) : !itemTemVazios(item));

            let matchStatusConf = true;
            if (filtroStatusConf) {
                if (isAmilLote) {
                    matchStatusConf = (item.situacao_portal || 'NAO_DIGITADO') === filtroStatusConf;
                } else {
                    const statusComoInt = item.status_conferencia && letraParaInt[item.status_conferencia]
                        ? letraParaInt[item.status_conferencia]
                        : item.StatusConferencia?.toString();
                    matchStatusConf = ['I', 'F'].includes(filtroStatusConf)
                        ? item.status_conferencia === filtroStatusConf
                        : statusComoInt === filtroStatusConf;
                }
            }

            const matchAnexo = !filtroAnexo
                || (filtroAnexo === 'com' ? Boolean(item.tem_anexo) : !item.tem_anexo);
            const matchConciliacao = !filtroConciliacao
                || (filtroConciliacao === 'sim'
                    ? item.StatusConciliacao?.toLowerCase() === 'conciliado'
                    : item.StatusConciliacao?.toLowerCase() !== 'conciliado');
            const matchRisco = !filtroRiscoGlosa || getMotivosGlosa(item).length > 0;

            return matchBusca && matchPaciente && matchProf && matchData
                && matchHorario && matchVazios && matchStatusConf && matchAnexo && matchConciliacao && matchRisco;
        });
    }, [
        itensLote, filtroBuscaGuia, filtroPaciente, filtroProfissional,
        filtroData, filtroHorario, filtroVazios, filtroStatusConf, filtroAnexo, filtroConciliacao, filtroRiscoGlosa, isAmilLote, conflitosGlosaMap
    ]);

    const handleSort = (field) => {
        if (sortField === field) {
            setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortDirection('asc');
        }
    };

    const sortedItens = useMemo(() => {
        return [...filteredItens].sort((a, b) => {
            if (!sortField) return 0;
            let valA, valB;
            if (sortField === 'nome') {
                valA = a.nome_beneficiario || '';
                valB = b.nome_beneficiario || '';
            } else if (sortField === 'data') {
                valA = a.dataRealizacao || '';
                valB = b.dataRealizacao || '';
            } else if (sortField === 'status_conf') {
                valA = isAmilLote ? (a.situacao_portal || '') : (a.StatusConferencia || 0);
                valB = isAmilLote ? (b.situacao_portal || '') : (b.StatusConferencia || 0);
            } else if (sortField === 'conciliacao') {
                valA = a.StatusConciliacao || '';
                valB = b.StatusConciliacao || '';
            } else if (sortField === 'anexo') {
                valA = a.tem_anexo ? 1 : 0;
                valB = b.tem_anexo ? 1 : 0;
            }
            if (typeof valA === 'string') {
                return sortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
            }
            return sortDirection === 'asc'
                ? (valA > valB ? 1 : valA < valB ? -1 : 0)
                : (valB > valA ? 1 : valB < valA ? -1 : 0);
        });
    }, [filteredItens, sortField, sortDirection, isAmilLote]);

    useEffect(() => {
        setCurrentPage(1);
    }, [
        filtroBuscaGuia, filtroPaciente, filtroProfissional, filtroData,
        filtroHorario, filtroVazios, filtroStatusConf, filtroAnexo,
        filtroConciliacao, filtroRiscoGlosa, sortField, sortDirection, pageSize
    ]);

    const totalPages = Math.max(1, Math.ceil(sortedItens.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const startIndex = (safePage - 1) * pageSize;
    const paginatedItens = useMemo(
        () => sortedItens.slice(startIndex, startIndex + pageSize),
        [sortedItens, startIndex, pageSize]
    );

    const totalItens = filteredItens.length;
    const totalStatus67 = filteredItens.filter(i => i.StatusConferencia == 67).length;
    const totalValorConferidos = filteredItens.filter(i => i.StatusConferencia == 67).reduce((acc, i) => acc + (i.ValorProcedimento || 0), 0);
    const totalStatus78 = filteredItens.filter(i => i.StatusConferencia == 78 && i.status_conferencia !== 'F').length;
    const totalForaPrazo = filteredItens.filter(i => i.status_conferencia === 'F').length;
    const totalStatus82 = filteredItens.filter(i => i.StatusConferencia == 82).length;
    const totalConciliados = filteredItens.filter(i => i.StatusConciliacao?.toLowerCase() === 'conciliado').length;
    const totalRiscosGlosa = useMemo(() => itensLote.filter(i => getMotivosGlosa(i).length > 0).length, [itensLote, conflitosGlosaMap, isAmilLote]);

    const copyText = (val) => {
        if (!val) return;
        navigator.clipboard?.writeText(String(val));
    };

    const handleExportExcel = () => {
        const statusLabel = (item) => {
            if (isAmilLote) {
                const mapAmil = {
                    NAO_DIGITADO: 'Em digitação',
                    DIGITADO: 'Digitação Concluída (Aceito)',
                    ENVIADO: 'Enviado',
                    CANCELADO: 'Cancelado',
                };
                return mapAmil[item.situacao_portal] || 'Em digitação';
            }
            if (item.status_conferencia === 'I') return 'Inapto (sem data)';
            if (item.status_conferencia === 'F') return 'Fora do Prazo (expirado)';
            if (item.status_conferencia === 'A') return 'Aceito';
            if (item.status_conferencia === 'P') return 'Pendente';
            if (item.status_conferencia === 'R') return 'Recusado';
            return item.StatusConferencia == 67 ? 'Conferido' : item.StatusConferencia == 78 ? 'Não Conferido' : item.StatusConferencia == 82 ? 'Removido' : item.StatusConferencia;
        };
        const headers = isAmilLote
            ? ['Detalhe ID', 'Pedido (Guia)', 'Guia Prestador', 'Senha', 'Beneficiário', 'Nome', 'Data Realização', 'Hora Início', 'Hora Fim', 'Profissional', 'Cód. AMIL Prof.', 'CBO', 'Cód. Faturamento', 'Valor', 'Status Conf.', 'Conciliação']
            : ['Detalhe ID', 'Guia', 'Beneficiário', 'Nome', 'Data Realização', 'Valor', 'Status Conf.', 'Conciliação', 'Anexo'];
        const csvContent = [headers.join(';')].concat(filteredItens.map(item => (
            isAmilLote ? [
                item.detalheId,
                item.Guia || '',
                item.numero_guia_prestador || '',
                item.senha || '',
                item.CodigoBeneficiario || '',
                item.nome_beneficiario || '',
                item.dataRealizacao || '',
                item.hora_inicio || '',
                item.hora_fim || '',
                item.profissional_nome || '',
                item.profissional_codigo_amil || '',
                item.profissional_cbo || item.portal_meta?.cbo || '',
                item.cod_procedimento_fat || '',
                item.ValorProcedimento || 0,
                statusLabel(item),
                item.StatusConciliacao || ''
            ] : [
                item.detalheId,
                item.Guia,
                item.CodigoBeneficiario,
                item.nome_beneficiario || '',
                item.dataRealizacao,
                item.ValorProcedimento || 0,
                statusLabel(item),
                item.StatusConciliacao || '',
                item.tem_anexo ? 'Sim' : 'Não'
            ]
        ).join(';'))).join('\n');
        const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `lote_${lote?.numero_lote || lote?.id_lote}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleSaveAmilCampo = async (item, patch, localPatch) => {
        try {
            await api.put(`/lotes/itens/${item.id}`, patch);
            setItensLote(prev => prev.map(i => i.id === item.id ? { ...i, ...localPatch } : i));
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao salvar alteração do item');
        }
    };

    const handleSaveInlineDate = async (item, newDateVal) => {
        setEditingDateItemId(null);
        if (newDateVal === item.dataRealizacao) return;
        if (newDateVal && !/^\d{4}-\d{2}-\d{2}$/.test(newDateVal)) {
            alert('Formato inválido. Use AAAA-MM-DD.');
            return;
        }
        try {
            await api.put(`/lotes/itens/${item.id}`, { data_realizacao: newDateVal || null, auto_envio: autoEnvio });
            setItensLote(prev => prev.map(i => i.id === item.id ? { ...i, dataRealizacao: newDateVal } : i));
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao atualizar data');
        }
    };

    const handleStatusClick = async (item) => {
        if (isAmilLote) return; // Status AMIL é controlado pelo retorno do portal
        if (item.status_conferencia === 'I') {
            alert('Item Inapto (sem data de realização) — o status não pode ser alterado manualmente.');
            return;
        }
        if (item.status_conferencia === 'F') {
            alert('Guia com prazo de faturamento expirado no portal — o portal não permite mais nenhuma ação neste item.'
                + (item.portal_meta?.fora_prazo?.erro ? `\n\nPortal: ${item.portal_meta.fora_prazo.erro}` : ''));
            return;
        }
        let nextStatus = 78;
        if (item.StatusConferencia == 78) nextStatus = 67;
        else if (item.StatusConferencia == 67) nextStatus = 82;
        try {
            await api.put(`/lotes/itens/${item.id}`, { status_conferencia: nextStatus, auto_envio: autoEnvio });
            setItensLote(prev => prev.map(i => i.id === item.id
                ? { ...i, StatusConferencia: nextStatus, status_conferencia: ({ 67: 'A', 78: 'P', 82: 'R' })[nextStatus] || i.status_conferencia }
                : i));
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao atualizar status');
        }
    };

    const handleImportarCodigosFat = async () => {
        if (!lote) return;
        if (!window.confirm('Aplicar o código de faturamento correspondente de Base Guias / Códigos de Autorização nos itens deste lote?')) return;
        setImportandoCodigos(true);
        try {
            const res = await api.post(`/lotes/${lote.id_lote}/importar-codigos-faturamento-amil`);
            alert(res.data?.message || 'Códigos aplicados!');
            await loadDados();
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao importar códigos de faturamento.');
        } finally {
            setImportandoCodigos(false);
        }
    };

    const handleEnviarAmil = async (itemIds = null) => {
        if (!lote) return;
        setEnviandoAmil(true);
        try {
            const res = await api.post(`/lotes/${lote.id_lote}/enviar-amil`, {
                item_ids: itemIds,
                enviar_observacao: usarObservacaoAmil,
                observacao_texto: usarObservacaoAmil ? (observacaoAmilTexto.trim() || DEFAULT_OBS_AMIL) : null,
            });
            alert(res.data?.message || 'Job de envio criado!');
        } catch (e) {
            const det = e.response?.data?.detail;
            if (det && typeof det === 'object' && det.invalidos) {
                const resumo = det.invalidos.slice(0, 6).map(x => `Guia ${x.guia}: falta ${x.faltantes.join(', ')}`).join('\n');
                alert(`${det.message}\n\n${resumo}`);
            } else {
                alert(typeof det === 'string' ? det : 'Erro ao enviar itens AMIL.');
            }
        } finally {
            setEnviandoAmil(false);
        }
    };

    const handleSendItem = async (item) => {
        if (isAmilLote) {
            await handleEnviarAmil([item.id]);
            return;
        }
        if (item.status_conferencia === 'I') {
            alert('Item Inapto (sem data de realização) — não pode ser enviado ao portal.');
            return;
        }
        if (item.status_conferencia === 'F') {
            alert('Guia com prazo de faturamento expirado no portal — o portal não permite mais nenhuma ação neste item.');
            return;
        }
        try {
            await api.put(`/lotes/itens/${item.id}`, { auto_envio: true });
            alert(`Job de conferência (OP18) enviado com sucesso para o item ${item.detalheId}!`);
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao enviar Job de conferência (OP18)');
        }
    };

    const handleConferirTodos = async () => {
        // Inaptos e Fora do Prazo ficam de fora (portal não permite ação)
        const itensPendentes = filteredItens.filter(i => i.StatusConferencia !== 67 && !['I', 'F'].includes(i.status_conferencia));
        if (itensPendentes.length === 0) {
            alert('Todos os itens elegíveis já estão conferidos.');
            return;
        }
        if (!window.confirm(
            `Confirmar "Conferido" para ${itensPendentes.length} item(ns)?` +
            (autoEnvio ? '\nJobs de conferência (OP18) serão criados automaticamente para cada item.' : '')
        )) return;
        setConferindoTodos(true);
        try {
            const { data } = await api.post(`/lotes/${lote.id_lote}/itens/acao-lote`, {
                item_ids: itensPendentes.map(i => i.id),
                status_conferencia: 67,
                auto_envio: autoEnvio
            });
            const idsAtualizados = new Set(data.atualizados_ids || []);
            setItensLote(prev => prev.map(i => idsAtualizados.has(i.id) ? { ...i, StatusConferencia: 67, status_conferencia: 'A' } : i));
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao conferir itens em lote.');
        } finally {
            setConferindoTodos(false);
        }
    };

    const handleRemoverTodos = async () => {
        const itensElegiveis = filteredItens.filter(i => i.StatusConferencia !== 82 && !['I', 'F', 'R'].includes(i.status_conferencia));
        if (itensElegiveis.length === 0) {
            alert('Nenhum item elegível para remover nos filtros atuais.');
            return;
        }
        if (!window.confirm(
            `Confirmar "Removido / Recusado" para ${itensElegiveis.length} item(ns) filtrado(s)?` +
            (autoEnvio ? '\nJobs de remoção (OP18) serão criados automaticamente para cada item.' : '')
        )) return;
        setRemovendoTodos(true);
        try {
            const { data } = await api.post(`/lotes/${lote.id_lote}/itens/acao-lote`, {
                item_ids: itensElegiveis.map(i => i.id),
                status_conferencia: 82,
                auto_envio: autoEnvio
            });
            const idsAtualizados = new Set(data.atualizados_ids || []);
            setItensLote(prev => prev.map(i => idsAtualizados.has(i.id) ? { ...i, StatusConferencia: 82, status_conferencia: 'R' } : i));
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao remover itens em lote.');
        } finally {
            setRemovendoTodos(false);
        }
    };

    const handleSyncLote = async () => {
        if (!lote || !formConfig?.rotina_sync) return;
        let params;
        if (formConfig.tipo_formulario === 'periodo') {
            if (isAmilLote) {
                params = {
                    data_ini: (lote.data_inicio || '').split('T')[0],
                    data_fim: (lote.data_fim || '').split('T')[0],
                    id_lote_interno: lote.id_lote,
                    situacoes: ['NAO_DIGITADO', 'DIGITADO'],
                };
            } else {
                const isoToBr = (s) => (s || '').split('T')[0].split('-').reverse().join('/');
                params = { data_ini: isoToBr(lote.data_inicio), data_fim: isoToBr(lote.data_fim), guia: '' };
            }
        } else {
            params = { numero_lote: lote.numero_lote, codigoPrestador: lote.cod_prestador };
            if (formConfig.requer_protocolo) {
                params.protocolo = lote.protocolo;
                params.id_lote_interno = lote.id_lote;
            }
        }
        try {
            await api.post('/jobs/', {
                type: 'single',
                id_convenio: lote.id_convenio,
                rotina: formConfig.rotina_sync,
                params: JSON.stringify(params),
            });
            alert('Sincronização solicitada para o lote.');
        } catch (err) {
            alert(err.response?.data?.detail || 'Erro ao sincronizar lote');
        }
    };

    const renderAmilStatusIcon = (item) => {
        const sit = item.situacao_portal || 'NAO_DIGITADO';
        if (sit === 'DIGITADO') {
            return (
                <span className="inline-flex items-center justify-center text-emerald-400 cursor-help" title="Digitação Concluída (Aceito)">
                    <CheckCircle size={17} />
                </span>
            );
        }
        if (sit === 'ENVIADO') {
            return (
                <span className="inline-flex items-center justify-center text-indigo-400 cursor-help" title="Enviado ao Faturamento">
                    <Send size={16} />
                </span>
            );
        }
        if (sit === 'CANCELADO') {
            return (
                <span className="inline-flex items-center justify-center text-red-400 cursor-help" title="Cancelado no Portal">
                    <XCircle size={17} />
                </span>
            );
        }
        return (
            <span className="inline-flex items-center justify-center text-amber-400 cursor-help" title="Em digitação (Pendente)">
                <Clock size={17} />
            </span>
        );
    };

    return (
        <div className="flex flex-col h-full bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-2xl">
            {/* Header */}
            <div className="p-4 border-b border-slate-800 flex flex-wrap justify-between items-center gap-3 bg-slate-800/50 shrink-0">
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => navigate('/faturamento/lotes')}
                        className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 transition-colors"
                        title="Voltar para Lotes"
                    >
                        <ArrowLeft size={18} />
                    </button>
                    <div>
                        <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2 flex-wrap">
                            <Layers size={18} className="text-indigo-400" />
                            Itens do Lote #{lote?.numero_lote || lote?.id_lote || id_lote}
                            {tissConfigVigente && (
                                <span
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono bg-sky-500/15 text-sky-300 border border-sky-500/30"
                                    title={`Padrão TISS parametrizado para este convênio (vigência desde ${tissConfigVigente.vigencia_inicio})`}
                                >
                                    <FileCode2 size={12} /> TISS {tissConfigVigente.versao_tiss}
                                    {tissConfigVigente.politica_guia ? ` · ${tissConfigVigente.politica_guia}` : ''}
                                </span>
                            )}
                            {isAmilLote && totalRiscosGlosa > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setFiltroRiscoGlosa(prev => !prev)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                                        filtroRiscoGlosa
                                            ? 'bg-red-500 text-white border-red-400 shadow-sm'
                                            : 'bg-red-500/15 text-red-400 border-red-500/30 hover:bg-red-500/25'
                                    }`}
                                    title="Clique para filtrar itens com risco de glosa (profissional/horário vazio, conflito de agenda ou cód. faturamento = autorização)"
                                >
                                    <AlertTriangle size={12} /> {totalRiscosGlosa} Risco(s) de Glosa
                                </button>
                            )}
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Status do Lote: {lote?.status || '-'} {lote?.data_inicio ? `• ${formatDateDisplay(lote.data_inicio)} a ${formatDateDisplay(lote.data_fim)}` : ''}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {!isAmilLote && (
                        <button
                            onClick={() => setAutoEnvio(!autoEnvio)}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-colors ${autoEnvio ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/50' : 'bg-slate-800 text-slate-400 border border-slate-700 hover:bg-slate-700'}`}
                        >
                            {autoEnvio ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                            Envio Automático
                        </button>
                    )}
                    <button
                        onClick={handleExportExcel}
                        disabled={filteredItens.length === 0}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 rounded-lg border border-emerald-500/30 text-xs transition-colors disabled:opacity-50"
                    >
                        <Download size={14} /> Exportar
                    </button>
                    {(tissConfigVigente || Number(lote?.id_convenio) === 6) && (
                        <button
                            type="button"
                            onClick={() => {
                                if (tissPainelAberto) {
                                    setTissPainelAberto(false);
                                } else {
                                    setTissPainelAberto(true);
                                    setTissAutoRunKey(k => k + 1);
                                }
                            }}
                            disabled={!lote?.numero_lote}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                                tissPainelAberto
                                    ? 'bg-sky-500/30 text-sky-200 border-sky-400/60'
                                    : 'bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 border-sky-500/30'
                            }`}
                            title="Abrir Checklist Pré-Lote TISS (V1–V9, pendências de anexo e geração de XML validado por XSD)"
                        >
                            <ShieldCheck size={14} /> Checklist TISS & XML
                        </button>
                    )}
                    {isAmilLote ? (
                        <>
                            <button
                                onClick={handleImportarCodigosFat}
                                disabled={importandoCodigos || itensLote.length === 0}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 rounded-lg border border-amber-500/30 text-xs transition-colors disabled:opacity-50"
                                title="Aplicar código de faturamento correspondente da guia (Base Guias / Códigos Autorização)"
                            >
                                <Tag size={14} /> {importandoCodigos ? 'Importando...' : 'Importar Cód. Faturamento'}
                            </button>
                            <button
                                onClick={() => handleEnviarAmil(filteredItens.map(i => i.id))}
                                disabled={enviandoAmil || filteredItens.length === 0}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
                            >
                                <Send size={14} /> {enviandoAmil ? 'Enviando...' : `Enviar em Lote (${filteredItens.length})`}
                            </button>
                        </>
                    ) : (
                        <>
                            <button
                                onClick={handleConferirTodos}
                                disabled={conferindoTodos || removendoTodos || filteredItens.filter(i => i.StatusConferencia !== 67 && !['I', 'F'].includes(i.status_conferencia)).length === 0}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 rounded-lg border border-emerald-600/30 text-xs transition-colors disabled:opacity-50"
                            >
                                <CheckCircle size={14} />
                                {conferindoTodos ? 'Conferindo...' : `Conferir todos (${filteredItens.filter(i => i.StatusConferencia !== 67 && !['I', 'F'].includes(i.status_conferencia)).length})`}
                            </button>
                            {Number(lote?.id_convenio) === 6 && (
                                <button
                                    onClick={handleRemoverTodos}
                                    disabled={removendoTodos || conferindoTodos || filteredItens.filter(i => i.StatusConferencia !== 82 && !['I', 'F', 'R'].includes(i.status_conferencia)).length === 0}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600/20 text-red-400 hover:bg-red-600/30 rounded-lg border border-red-600/30 text-xs transition-colors disabled:opacity-50"
                                    title={`Marcar todos os itens filtrados como Removido/Recusado (Inaptos e Fora do Prazo ficam de fora)${autoEnvio ? ' e criar Jobs OP18' : ''}`}
                                >
                                    <XCircle size={14} />
                                    {removendoTodos ? 'Removendo...' : `Remover todos (${filteredItens.filter(i => i.StatusConferencia !== 82 && !['I', 'F', 'R'].includes(i.status_conferencia)).length})`}
                                </button>
                            )}
                        </>
                    )}
                    <button
                        onClick={handleSyncLote}
                        disabled={!formConfig?.rotina_sync}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30 rounded-lg border border-indigo-500/30 text-xs transition-colors disabled:opacity-50"
                    >
                        <RefreshCw size={14} /> Sincronizar
                    </button>
                    <button
                        onClick={loadDados}
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700"
                        title="Recarregar página"
                    >
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                    </button>
                </div>
            </div>

            {(tissConfigVigente || Number(lote?.id_convenio) === 6) && (
                <TissChecklistPanel
                    numeroLote={lote?.numero_lote}
                    idConvenio={lote?.id_convenio}
                    isOpen={tissPainelAberto}
                    onClose={() => setTissPainelAberto(false)}
                    onFiltrarSemAnexo={() => setFiltroAnexo('sem')}
                    autoRunKey={tissAutoRunKey}
                />
            )}

            {loading ? (
                <div className="flex justify-center items-center flex-1 text-slate-500">Carregando itens...</div>
            ) : (
                <>
                    {/* Mini Dashboard (cards clicáveis atuam como atalho de filtro) */}
                    <div className="bg-slate-800/60 px-4 py-3 border-b border-slate-700/70 grid grid-cols-2 md:grid-cols-6 gap-3 shrink-0">
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="bg-slate-900/60 hover:bg-slate-900 p-2.5 rounded-lg border border-slate-700/60 flex flex-col items-center transition-colors"
                            title="Mostrar todos os itens"
                        >
                            <span className="text-[11px] text-slate-400 uppercase font-semibold">Total Itens</span>
                            <span className="text-xl font-bold text-slate-100 mt-0.5">{totalItens}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setFiltroStatusConf(prev => prev === (isAmilLote ? 'DIGITADO' : '67') ? '' : (isAmilLote ? 'DIGITADO' : '67'))}
                            className={`bg-emerald-500/10 hover:bg-emerald-500/20 p-2.5 rounded-lg border flex flex-col items-center transition-all ${
                                filtroStatusConf === (isAmilLote ? 'DIGITADO' : '67') ? 'border-emerald-400 ring-1 ring-emerald-400/50' : 'border-emerald-500/20'
                            }`}
                        >
                            <span className="text-[11px] text-emerald-500/80 uppercase font-semibold">{isAmilLote ? 'Digitado' : 'Conferido'}</span>
                            <span className="text-xl font-bold text-emerald-400 mt-0.5">{totalStatus67}</span>
                        </button>
                        <div className="bg-teal-500/10 p-2.5 rounded-lg border border-teal-500/20 flex flex-col items-center">
                            <span className="text-[11px] text-teal-500/80 uppercase font-semibold">Valor Conf.</span>
                            <span className="text-base font-bold text-teal-400 mt-0.5">
                                {totalValorConferidos > 1000 ? `R$ ${(totalValorConferidos / 1000).toFixed(1)}k` : `R$ ${totalValorConferidos.toFixed(2)}`}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setFiltroStatusConf(prev => prev === (isAmilLote ? 'NAO_DIGITADO' : '78') ? '' : (isAmilLote ? 'NAO_DIGITADO' : '78'))}
                            className={`bg-amber-500/10 hover:bg-amber-500/20 p-2.5 rounded-lg border flex flex-col items-center transition-all ${
                                filtroStatusConf === (isAmilLote ? 'NAO_DIGITADO' : '78') ? 'border-amber-400 ring-1 ring-amber-400/50' : 'border-amber-500/20'
                            }`}
                        >
                            <span className="text-[11px] text-amber-500/80 uppercase font-semibold">{isAmilLote ? 'Em Digitação' : 'Não Conferido'}</span>
                            <span className="text-xl font-bold text-amber-400 mt-0.5">{totalStatus78}</span>
                        </button>
                        {!isAmilLote && (
                            <button
                                type="button"
                                onClick={() => setFiltroStatusConf(prev => prev === 'F' ? '' : 'F')}
                                className={`bg-orange-500/10 hover:bg-orange-500/20 p-2.5 rounded-lg border flex flex-col items-center transition-all ${
                                    filtroStatusConf === 'F' ? 'border-orange-400 ring-1 ring-orange-400/50' : 'border-orange-500/20'
                                }`}
                                title="Guias com prazo de faturamento expirado no portal — nenhuma ação é permitida"
                            >
                                <span className="text-[11px] text-orange-500/80 uppercase font-semibold">Fora do Prazo</span>
                                <span className="text-xl font-bold text-orange-400 mt-0.5">{totalForaPrazo}</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => isAmilLote ? setFiltroRiscoGlosa(prev => !prev) : setFiltroStatusConf(prev => prev === '82' ? '' : '82')}
                            className={`bg-red-500/10 hover:bg-red-500/20 p-2.5 rounded-lg border flex flex-col items-center transition-all ${
                                (isAmilLote ? filtroRiscoGlosa : filtroStatusConf === '82')
                                    ? 'border-red-400 ring-1 ring-red-400/60 bg-red-500/20'
                                    : 'border-red-500/20'
                            }`}
                            title={isAmilLote ? 'Clique para filtrar apenas itens com Risco de Glosa' : 'Clique para filtrar Removidos'}
                        >
                            <span className="text-[11px] text-red-400 uppercase font-semibold">{isAmilLote ? 'Risco Glosa' : 'Removido'}</span>
                            <span className="text-xl font-bold text-red-400 mt-0.5">{isAmilLote ? totalRiscosGlosa : totalStatus82}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setFiltroConciliacao(prev => prev === 'sim' ? '' : 'sim')}
                            className={`bg-indigo-500/10 hover:bg-indigo-500/20 p-2.5 rounded-lg border flex flex-col items-center transition-all ${
                                filtroConciliacao === 'sim' ? 'border-indigo-400 ring-1 ring-indigo-400/50' : 'border-indigo-500/20'
                            }`}
                        >
                            <span className="text-[11px] text-indigo-400 uppercase font-semibold">Conciliados</span>
                            <span className="text-xl font-bold text-indigo-400 mt-0.5">{totalConciliados}</span>
                        </button>
                    </div>

                    {/* Barra de Filtros compacta e responsiva (larguras proporcionais ao conteúdo) */}
                    <div className="mx-4 mt-3 mb-4 px-3.5 py-2.5 bg-slate-800/75 border border-slate-700/70 rounded-xl shrink-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative w-full sm:w-64 lg:w-72">
                                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                <input
                                    type="text"
                                    placeholder="Guia Pedido, Prestador ou Senha..."
                                    className="w-full h-[32px] bg-slate-900/90 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg pl-8 pr-2.5 text-xs text-slate-200 placeholder-slate-500"
                                    value={filtroBuscaGuia}
                                    onChange={e => setFiltroBuscaGuia(e.target.value)}
                                />
                            </div>

                            <select
                                className="w-full sm:w-44 lg:w-48 h-[32px] bg-slate-900/90 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg px-2.5 text-xs text-slate-200"
                                value={filtroPaciente}
                                onChange={e => setFiltroPaciente(e.target.value)}
                                title="Filtrar por Paciente"
                            >
                                <option value="">Paciente: Todos</option>
                                {pacientesOptions.map(p => <option key={p} value={p}>{p}</option>)}
                            </select>

                            {isAmilLote && (
                                <select
                                    className="w-full sm:w-44 lg:w-48 h-[32px] bg-slate-900/90 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg px-2.5 text-xs text-slate-200"
                                    value={filtroProfissional}
                                    onChange={e => setFiltroProfissional(e.target.value)}
                                    title="Filtrar por Profissional"
                                >
                                    <option value="">Profissional: Todos</option>
                                    <option value="__VAZIO__">Profissional: Vazios</option>
                                    {profissionaisOptions.map(p => <option key={p} value={p}>{p}</option>)}
                                </select>
                            )}

                            <input
                                type="date"
                                title="Filtrar por Data"
                                className="w-[136px] h-[32px] bg-slate-900/90 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg px-2 text-xs text-slate-200"
                                value={filtroData}
                                onChange={e => setFiltroData(e.target.value)}
                            />

                            {isAmilLote && (
                                <select
                                    className="w-[132px] h-[32px] bg-slate-900/90 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg px-2 text-xs text-slate-200"
                                    value={filtroHorario}
                                    onChange={e => setFiltroHorario(e.target.value)}
                                >
                                    <option value="">Horário: Todos</option>
                                    <option value="preenchido">Horário: Preenchido</option>
                                    <option value="vazio">Horário: Vazio</option>
                                </select>
                            )}

                            <select
                                className="w-[132px] h-[32px] bg-slate-900/90 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg px-2 text-xs text-slate-200"
                                value={filtroVazios}
                                onChange={e => setFiltroVazios(e.target.value)}
                            >
                                <option value="">Valores: Todos</option>
                                <option value="vazios">Valores: Vazios</option>
                                <option value="completos">Valores: Completos</option>
                            </select>

                            <select
                                className="w-[144px] h-[32px] bg-slate-900/90 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg px-2 text-xs text-slate-200"
                                value={filtroStatusConf}
                                onChange={e => setFiltroStatusConf(e.target.value)}
                            >
                                <option value="">Status: Todos</option>
                                {isAmilLote ? (
                                    <>
                                        <option value="NAO_DIGITADO">Em digitação</option>
                                        <option value="DIGITADO">Digitado (Aceito)</option>
                                        <option value="ENVIADO">Enviado</option>
                                        <option value="CANCELADO">Cancelado</option>
                                    </>
                                ) : (
                                    <>
                                        <option value="67">Aceito / Conferido</option>
                                        <option value="78">Pendente / Não Conferido</option>
                                        <option value="82">Recusado / Removido</option>
                                        <option value="I">Inapto (sem data)</option>
                                        <option value="F">Fora do Prazo (expirado)</option>
                                    </>
                                )}
                            </select>

                            {!isAmilLote && (
                                <select
                                    className="w-[126px] h-[32px] bg-slate-900/90 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg px-2 text-xs text-slate-200"
                                    value={filtroAnexo}
                                    onChange={e => setFiltroAnexo(e.target.value)}
                                >
                                    <option value="">Anexo: Todos</option>
                                    <option value="com">Com Anexo</option>
                                    <option value="sem">Sem Anexo</option>
                                </select>
                            )}

                            <select
                                className="w-[142px] h-[32px] bg-slate-900/90 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg px-2 text-xs text-slate-200"
                                value={filtroConciliacao}
                                onChange={e => setFiltroConciliacao(e.target.value)}
                            >
                                <option value="">Conciliação: Todos</option>
                                <option value="sim">Conciliados</option>
                                <option value="nao">Não Conciliados</option>
                            </select>

                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="h-[32px] inline-flex items-center gap-1 px-2.5 bg-slate-700/80 hover:bg-slate-600 text-slate-200 rounded-lg text-xs transition-colors ml-auto"
                                    title="Limpar todos os filtros"
                                >
                                    <X size={13} /> Limpar
                                </button>
                            )}
                        </div>

                        {isAmilLote && (
                            <div className="pt-2.5 mt-2.5 border-t border-slate-700/60 flex flex-wrap items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={toggleUsarObservacaoAmil}
                                    className={`h-[32px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium border transition-colors shrink-0 ${
                                        usarObservacaoAmil
                                            ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 hover:bg-indigo-500/30'
                                            : 'bg-slate-900/80 text-slate-400 border-slate-700 hover:bg-slate-700/60'
                                    }`}
                                    title="Ativar ou desativar o envio automático de observação quando o código de faturamento diferir do código autorizado"
                                >
                                    {usarObservacaoAmil ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                                    Obs. Alteração Código
                                </button>
                                <input
                                    type="text"
                                    value={observacaoAmilTexto}
                                    onChange={(e) => handleObservacaoTextoChange(e.target.value)}
                                    disabled={!usarObservacaoAmil}
                                    placeholder="Mensagem de justificativa enviada no campo observação ao alterar código..."
                                    className="flex-1 min-w-[260px] h-[32px] bg-slate-900/90 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg px-3 text-xs text-slate-200 placeholder-slate-500 disabled:opacity-45 disabled:cursor-not-allowed"
                                />
                            </div>
                        )}
                    </div>

                    {/* Tabela com espaçamento e proporções adequadas */}
                    <div className="mx-4 mb-2.5 rounded-xl border border-slate-800 bg-slate-900/60 overflow-auto flex-1 relative">
                        <table className="w-full text-left text-sm text-slate-300">
                            <thead className="text-[11px] uppercase tracking-wide bg-slate-800/95 text-slate-400 font-semibold sticky top-0 border-b border-slate-700 z-10">
                                <tr>
                                    {!isAmilLote && <th className="px-2.5 py-3">Detalhe ID</th>}
                                    {isAmilLote && (
                                        <th className="px-3 py-3 min-w-[215px] w-[240px] cursor-pointer hover:text-slate-200" onClick={() => handleSort('nome')}>
                                            Paciente
                                        </th>
                                    )}
                                    <th className="px-2.5 py-3 w-[118px]">{isAmilLote ? 'Senha' : 'Guia'}</th>
                                    {!isAmilLote && <th className="px-2.5 py-3">Beneficiário</th>}
                                    {!isAmilLote && (
                                        <th className="px-3 py-3 min-w-[200px] cursor-pointer hover:text-slate-200" onClick={() => handleSort('nome')}>
                                            Paciente
                                        </th>
                                    )}
                                    <th className="px-2.5 py-3 w-[98px] cursor-pointer hover:text-slate-200" onClick={() => handleSort('data')}>Data</th>
                                    {isAmilLote && <th className="px-2 py-3 w-[104px]">Início</th>}
                                    {isAmilLote && <th className="px-2 py-3 w-[104px]">Fim</th>}
                                    {isAmilLote && <th className="px-2.5 py-3 min-w-[225px] w-[245px]">Profissional</th>}
                                    {isAmilLote && <th className="px-2 py-3 w-[84px]">CBO</th>}
                                    {isAmilLote && <th className="px-2.5 py-3 w-[116px]">Cód. Fat.</th>}
                                    <th className="px-2.5 py-3 w-[88px]">Valor</th>
                                    <th className="px-2 py-3 w-[62px] text-center cursor-pointer hover:text-slate-200" onClick={() => handleSort('status_conf')}>Status</th>
                                    <th className="px-2 py-3 w-[58px] text-center cursor-pointer hover:text-slate-200" onClick={() => handleSort('conciliacao')}>Concil.</th>
                                    {!isAmilLote && <th className="px-2 py-3 w-[58px] text-center cursor-pointer hover:text-slate-200" onClick={() => handleSort('anexo')}>Anexo</th>}
                                    <th className="px-2.5 py-3 w-[52px] text-right">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-700/50">
                                {sortedItens.length === 0 ? (
                                    <tr>
                                        <td colSpan={isAmilLote ? '12' : '10'} className="px-4 py-8 text-center text-slate-500">
                                            Nenhum item encontrado.
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedItens.map((item) => {
                                        const riscos = getRiscosPorColuna(item);
                                        const temGlosa = riscos.todos.length > 0;
                                        const concilOk = item.StatusConciliacao?.toLowerCase() === 'conciliado';
                                        return (
                                            <tr key={item.id} className={`hover:bg-slate-800/40 transition-colors ${temGlosa ? 'bg-red-950/10' : ''}`}>
                                                {!isAmilLote && <td className="px-2.5 py-2 font-mono text-xs">{item.detalheId}</td>}
                                                {isAmilLote && (
                                                    <td className="px-3 py-2 text-xs min-w-[215px] w-[240px]">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="truncate max-w-[205px]" title={item.nome_beneficiario || ''}>
                                                                {item.nome_beneficiario || '-'}
                                                            </span>
                                                            {item.CodigoBeneficiario && (
                                                                <span
                                                                    onClick={() => copyText(item.CodigoBeneficiario)}
                                                                    className="text-slate-400 hover:text-indigo-400 cursor-help shrink-0"
                                                                    title={`Carteirinha: ${item.CodigoBeneficiario} (clique para copiar)`}
                                                                >
                                                                    <CreditCard size={13} />
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                                <td className="px-2.5 py-2 font-mono text-xs whitespace-nowrap">
                                                    {isAmilLote ? (
                                                        <div className="flex items-center gap-1.5">
                                                            <span
                                                                onClick={() => copyText(item.senha || item.Guia)}
                                                                className={`cursor-pointer hover:text-indigo-300 ${riscos.senha.length > 0 ? 'text-red-400' : ''}`}
                                                                title="Clique para copiar Senha"
                                                            >
                                                                {item.senha || item.Guia || '-'}
                                                            </span>
                                                            {riscos.senha.length > 0 && (
                                                                <span
                                                                    className="text-red-500 cursor-help shrink-0"
                                                                    title={`Risco de Glosa: ${riscos.senha.join(' | ')}`}
                                                                >
                                                                    <AlertTriangle size={14} />
                                                                </span>
                                                            )}
                                                            <span
                                                                className="text-slate-400 hover:text-indigo-400 cursor-help"
                                                                title={`Pedido: ${item.Guia || '-'} | Guia Prestador: ${item.numero_guia_prestador || '-'} | Detalhe ID: ${item.detalheId}`}
                                                            >
                                                                <Info size={14} />
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <span>{item.Guia}</span>
                                                    )}
                                                </td>
                                                {!isAmilLote && <td className="px-2.5 py-2 font-mono text-xs">{item.CodigoBeneficiario}</td>}
                                                {!isAmilLote && (
                                                    <td className="px-3 py-2 text-xs min-w-[200px]">
                                                        <span className="truncate block max-w-[210px]" title={item.nome_beneficiario || ''}>
                                                            {item.nome_beneficiario || '-'}
                                                        </span>
                                                    </td>
                                                )}
                                                <td className="px-2.5 py-2 whitespace-nowrap">
                                                    <div className="flex items-center gap-1">
                                                        {editingDateItemId === item.id ? (
                                                            <input
                                                                type="date"
                                                                value={editingDateValue}
                                                                onChange={e => setEditingDateValue(e.target.value)}
                                                                onBlur={() => handleSaveInlineDate(item, editingDateValue)}
                                                                onKeyDown={e => {
                                                                    if (e.key === 'Enter') handleSaveInlineDate(item, editingDateValue);
                                                                    if (e.key === 'Escape') setEditingDateItemId(null);
                                                                }}
                                                                className="bg-slate-850 border border-slate-650 rounded px-2 py-1 text-xs text-slate-200 w-[125px]"
                                                                autoFocus
                                                            />
                                                        ) : (
                                                            <div
                                                                onClick={() => {
                                                                    setEditingDateItemId(item.id);
                                                                    setEditingDateValue(item.dataRealizacao || '');
                                                                }}
                                                                className={`cursor-pointer hover:bg-slate-800/80 px-1.5 py-1 rounded inline-flex items-center gap-1.5 group text-xs ${
                                                                    riscos.data.length > 0 ? 'text-red-300 border border-red-500/75' : ''
                                                                }`}
                                                                title="Clique para editar data"
                                                            >
                                                                <span>{formatDateDisplay(item.dataRealizacao)}</span>
                                                                <Calendar size={12} className="opacity-0 group-hover:opacity-100 text-slate-400" />
                                                            </div>
                                                        )}
                                                        {riscos.data.length > 0 && (
                                                            <span
                                                                className="text-red-500 cursor-help shrink-0"
                                                                title={`Risco de Glosa: ${riscos.data.join(' | ')}`}
                                                            >
                                                                <AlertTriangle size={14} />
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                {isAmilLote && (
                                                    <td className="px-2 py-2">
                                                        <div className="flex items-center gap-1">
                                                            <input
                                                                type="time"
                                                                defaultValue={item.hora_inicio || ''}
                                                                onBlur={(e) => {
                                                                    const v = e.target.value;
                                                                    if (v !== (item.hora_inicio || '')) {
                                                                        handleSaveAmilCampo(item, { hora_inicio: v }, { hora_inicio: v });
                                                                    }
                                                                }}
                                                                className={`bg-slate-900 border rounded px-1.5 py-1 text-xs text-slate-200 w-[82px] ${
                                                                    riscos.horaIni.length > 0 ? 'border-red-500/75' : 'border-slate-700'
                                                                }`}
                                                            />
                                                            {riscos.horaIni.length > 0 && (
                                                                <span
                                                                    className="text-red-500 cursor-help shrink-0"
                                                                    title={`Risco de Glosa: ${riscos.horaIni.join(' | ')}`}
                                                                >
                                                                    <AlertTriangle size={14} />
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                                {isAmilLote && (
                                                    <td className="px-2 py-2">
                                                        <div className="flex items-center gap-1">
                                                            <input
                                                                type="time"
                                                                defaultValue={item.hora_fim || ''}
                                                                onBlur={(e) => {
                                                                    const v = e.target.value;
                                                                    if (v !== (item.hora_fim || '')) {
                                                                        handleSaveAmilCampo(item, { hora_fim: v }, { hora_fim: v });
                                                                    }
                                                                }}
                                                                className={`bg-slate-900 border rounded px-1.5 py-1 text-xs text-slate-200 w-[82px] ${
                                                                    riscos.horaFim.length > 0 ? 'border-red-500/75' : 'border-slate-700'
                                                                }`}
                                                            />
                                                            {riscos.horaFim.length > 0 && (
                                                                <span
                                                                    className="text-red-500 cursor-help shrink-0"
                                                                    title={`Risco de Glosa: ${riscos.horaFim.join(' | ')}`}
                                                                >
                                                                    <AlertTriangle size={14} />
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                                {isAmilLote && (() => {
                                                    const cboItem = (item.profissional_cbo || item.portal_meta?.cbo || '').trim();
                                                    const valorSelect = item.id_corpo_clinico
                                                        ? (profissionaisAmilOpcoes.some(o => o.key === `${item.id_corpo_clinico}::${cboItem}`)
                                                            ? `${item.id_corpo_clinico}::${cboItem}`
                                                            : (profissionaisAmilOpcoes.find(o => o.id === item.id_corpo_clinico)?.key || ''))
                                                        : '';
                                                    return (
                                                        <>
                                                            <td className="px-2.5 py-2 min-w-[225px] w-[245px]">
                                                                <div className="flex items-center gap-1.5">
                                                                    <select
                                                                        value={valorSelect}
                                                                        onChange={(e) => {
                                                                            const raw = e.target.value;
                                                                            if (!raw) {
                                                                                handleSaveAmilCampo(
                                                                                    item,
                                                                                    { id_corpo_clinico: 0, cbo: '' },
                                                                                    { id_corpo_clinico: null, profissional_nome: null, profissional_cbo: null, profissional_codigo_amil: null }
                                                                                );
                                                                                return;
                                                                            }
                                                                            const [idStr, cboStr = ''] = raw.split('::');
                                                                            const idProf = parseInt(idStr, 10);
                                                                            const profSel = profissionaisAmilOpcoes.find(p => p.key === raw);
                                                                            handleSaveAmilCampo(
                                                                                item,
                                                                                { id_corpo_clinico: idProf, cbo: cboStr },
                                                                                {
                                                                                    id_corpo_clinico: idProf || null,
                                                                                    profissional_nome: profSel?.nome || null,
                                                                                    profissional_cbo: cboStr || null,
                                                                                    profissional_codigo_amil: profSel?.codigo_amil || null,
                                                                                    portal_meta: { ...(item.portal_meta || {}), cbo: cboStr || null },
                                                                                }
                                                                            );
                                                                        }}
                                                                        className={`bg-slate-900 border rounded px-2 py-1 text-xs text-slate-200 w-full min-w-[195px] ${
                                                                            riscos.profissional.length > 0 ? 'border-red-500/75' : 'border-slate-700'
                                                                        }`}
                                                                    >
                                                                        <option value="">{item.profissional_nome || 'Selecione...'}</option>
                                                                        {profissionaisAmilOpcoes.map(p => (
                                                                            <option key={p.key} value={p.key}>
                                                                                {p.nome}{p.cbo ? ` — CBO ${p.cbo}` : ''}{p.codigo_amil ? ` (${p.codigo_amil})` : ''}
                                                                            </option>
                                                                        ))}
                                                                    </select>
                                                                    {riscos.profissional.length > 0 && (
                                                                        <span
                                                                            className="text-red-500 cursor-help shrink-0"
                                                                            title={`Risco de Glosa: ${riscos.profissional.join(' | ')}`}
                                                                        >
                                                                            <AlertTriangle size={15} />
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="px-2 py-2 w-[84px]">
                                                                <div className="flex items-center gap-1">
                                                                    <span
                                                                        className={`font-mono text-xs ${
                                                                            riscos.cbo.length > 0 ? 'text-red-400 font-semibold' : 'text-slate-300'
                                                                        }`}
                                                                        title={item.codigo_autorizacao_cbo ? `CBO esperado pela guia: ${item.codigo_autorizacao_cbo}` : undefined}
                                                                    >
                                                                        {cboItem || '-'}
                                                                    </span>
                                                                    {riscos.cbo.length > 0 && (
                                                                        <span
                                                                            className="text-red-500 cursor-help shrink-0"
                                                                            title={`Risco de Glosa: ${riscos.cbo.join(' | ')}`}
                                                                        >
                                                                            <AlertTriangle size={14} />
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </>
                                                    );
                                                })()}
                                                {isAmilLote && (
                                                    <td className="px-3 py-2">
                                                        <div className="flex items-center gap-1">
                                                            <input
                                                                type="text"
                                                                key={`fat-${item.id}-${item.cod_procedimento_fat || ''}`}
                                                                defaultValue={item.cod_procedimento_fat || ''}
                                                                onBlur={(e) => {
                                                                    const v = e.target.value.trim();
                                                                    if (v !== (item.cod_procedimento_fat || '')) {
                                                                        handleSaveAmilCampo(item, { cod_procedimento_fat: v }, { cod_procedimento_fat: v });
                                                                    }
                                                                }}
                                                                placeholder="Cód. Fat."
                                                                className={`bg-slate-900 border rounded px-2 py-1 text-xs font-mono text-slate-200 w-[92px] ${
                                                                    riscos.codFat.length > 0 ? 'border-red-500/75' : 'border-slate-700'
                                                                }`}
                                                            />
                                                            {riscos.codFat.length > 0 && (
                                                                <span
                                                                    className="text-red-500 cursor-help shrink-0"
                                                                    title={`Risco de Glosa: ${riscos.codFat.join(' | ')}`}
                                                                >
                                                                    <AlertTriangle size={15} />
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                                <td className="px-3 py-2 font-mono text-xs text-slate-100 whitespace-nowrap">
                                                    R$ {Number(item.ValorProcedimento || 0).toFixed(2)}
                                                </td>
                                                <td className="px-3 py-2 text-center">
                                                    {isAmilLote ? (
                                                        renderAmilStatusIcon(item)
                                                    ) : item.status_conferencia === 'I' ? (
                                                        <span className="inline-flex items-center text-slate-500 cursor-help" title="Inapto (sem data de realização)">
                                                            <XCircle size={16} />
                                                        </span>
                                                    ) : item.status_conferencia === 'F' ? (
                                                        <span
                                                            className="inline-flex items-center text-amber-500 cursor-help"
                                                            title={item.portal_meta?.fora_prazo?.erro
                                                                ? `Portal: ${item.portal_meta.fora_prazo.erro}`
                                                                : 'Fora do Prazo: guia com prazo de faturamento expirado — nenhuma ação é permitida'}
                                                        >
                                                            <AlertTriangle size={16} />
                                                        </span>
                                                    ) : (
                                                        <button onClick={() => handleStatusClick(item)} title="Clique para alternar status">
                                                            {item.status_conferencia === 'A' || item.StatusConferencia == 67 ? (
                                                                <span className="inline-flex items-center text-emerald-400"><CheckCircle size={16} /></span>
                                                            ) : item.status_conferencia === 'R' || item.StatusConferencia == 82 ? (
                                                                <span className="inline-flex items-center text-red-400"><XCircle size={16} /></span>
                                                            ) : (
                                                                <span className="inline-flex items-center text-blue-400"><HelpCircle size={16} /></span>
                                                            )}
                                                        </button>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-center">
                                                    {concilOk ? (
                                                        <span className="inline-flex items-center justify-center text-indigo-400 cursor-help" title="Conciliado">
                                                            <Link2 size={16} />
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center justify-center text-slate-500 cursor-help" title={item.StatusConciliacao || 'Não Conciliado'}>
                                                            <Clock size={15} />
                                                        </span>
                                                    )}
                                                </td>
                                                {!isAmilLote && (
                                                    <td className="px-3 py-2 text-center">
                                                        {item.tem_anexo ? (
                                                            <span className="inline-flex items-center text-emerald-400 cursor-help" title="Com Anexo">
                                                                <Paperclip size={15} />
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center text-slate-600 cursor-help" title="Sem Anexo">
                                                                <Paperclip size={15} />
                                                            </span>
                                                        )}
                                                    </td>
                                                )}
                                                <td className="px-3 py-2 text-right">
                                                    <button
                                                        onClick={() => handleSendItem(item)}
                                                        disabled={['I', 'F'].includes(item.status_conferencia)}
                                                        className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-slate-800 rounded transition-colors disabled:opacity-30"
                                                        title={isAmilLote ? 'Enviar item (OP6 AMIL)' : item.status_conferencia === 'F' ? 'Guia fora do prazo — o portal não permite mais nenhuma ação' : 'Enviar Job de Conferência OP18'}
                                                    >
                                                        <Send size={14} />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Paginação (25, 50, 100, 200 - padrão 100) */}
                    <div className="mx-4 mb-4 px-4 py-2.5 bg-slate-800/75 border border-slate-700/70 rounded-xl flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs text-slate-300">
                        <div className="flex flex-wrap items-center gap-3">
                            <span className="text-slate-400">
                                {sortedItens.length === 0 ? (
                                    'Mostrando 0 itens'
                                ) : (
                                    <>
                                        Mostrando <span className="font-semibold text-slate-200">{startIndex + 1}</span>–
                                        <span className="font-semibold text-slate-200">{Math.min(startIndex + pageSize, sortedItens.length)}</span> de{' '}
                                        <span className="font-semibold text-slate-200">{sortedItens.length}</span> itens
                                    </>
                                )}
                            </span>
                            <div className="flex items-center gap-2">
                                <span className="text-slate-400">Itens por página:</span>
                                <select
                                    value={pageSize}
                                    onChange={(e) => {
                                        setPageSize(Number(e.target.value));
                                        setCurrentPage(1);
                                    }}
                                    className="h-[30px] bg-slate-900 border border-slate-700 focus:border-indigo-500 focus:outline-none rounded-lg px-2 text-xs text-slate-200"
                                >
                                    <option value={25}>25</option>
                                    <option value={50}>50</option>
                                    <option value={100}>100</option>
                                    <option value={200}>200</option>
                                </select>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={safePage <= 1}
                                className="h-[30px] inline-flex items-center gap-1 px-2.5 bg-slate-900 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <ChevronLeft size={14} /> Anterior
                            </button>
                            <span className="px-2 text-slate-300">
                                Página <span className="font-semibold text-slate-100">{safePage}</span> de{' '}
                                <span className="font-semibold text-slate-100">{totalPages}</span>
                            </span>
                            <button
                                type="button"
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={safePage >= totalPages}
                                className="h-[30px] inline-flex items-center gap-1 px-2.5 bg-slate-900 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                Próxima <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
