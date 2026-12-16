import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import tissApi from '../services/tiss';
import { Layers, Plus, X, Search, RefreshCw, XCircle, CheckCircle, HelpCircle, Download, ToggleLeft, ToggleRight, Calendar, Send, Paperclip, FileUp, Clock, AlertCircle, AlertTriangle, Activity, ShieldCheck, FileCode2, Loader2 } from 'lucide-react';

export default function GestaoLotes() {
    const navigate = useNavigate();
    const [lotes, setLotes] = useState([]);
    const [convenios, setConvenios] = useState([]);
    const [loading, setLoading] = useState(false);
    const [selectedConvenio, setSelectedConvenio] = useState('');
    
    // Modal Novo Lote
    const [showNovoModal, setShowNovoModal] = useState(false);
    const [novoLoteForm, setNovoLoteForm] = useState({ data_ini: '', data_fim: '', cod_prestador: '' });
    const [autoEnvio, setAutoEnvio] = useState(false);
    // Strategy de lote do convênio: {tipo_formulario: 'periodo'|'numero',
    // lote_periodo_tipo, auto_periodo:{data_ini,data_fim}|null}
    const [formConfig, setFormConfig] = useState(null);
    const [tissConfigConv, setTissConfigConv] = useState(null);
    
    const [showItensModal, setShowItensModal] = useState(false);
    const [selectedLote, setSelectedLote] = useState(null);
    const [itensLote, setItensLote] = useState([]);
    const [loadingItens, setLoadingItens] = useState(false);
    
    // Filtros do modal de itens
    const [filtroGuia, setFiltroGuia] = useState('');
    const [filtroDetalhe, setFiltroDetalhe] = useState('');
    const [filtroBeneficiario, setFiltroBeneficiario] = useState('');
    const [filtroStatusConf, setFiltroStatusConf] = useState('');
    const [filtroAnexo, setFiltroAnexo] = useState('');
    const [filtroConciliacao, setFiltroConciliacao] = useState('');
    const [conferindoTodos, setConferindoTodos] = useState(false);
    const [removendoTodos, setRemovendoTodos] = useState(false);

    // Ordenação de itens do lote
    const [sortField, setSortField] = useState(null);
    const [sortDirection, setSortDirection] = useState('asc');

    // Edição inline da data
    const [editingDateItemId, setEditingDateItemId] = useState(null);
    const [editingDateValue, setEditingDateValue] = useState('');

    // AMIL (convênio 9): catálogo de profissionais + envio em lote
    const [profissionaisAmil, setProfissionaisAmil] = useState([]);
    const [enviandoAmil, setEnviandoAmil] = useState(false);
    const isAmilLote = selectedConvenio === '9';

    // Protocolo (capa) do lote no novo portal ConferenciaFaturamento (IPASGO)
    const [protocoloEdit, setProtocoloEdit] = useState({});

    // Checklist pré-lote TISS (plano E7): painel no modal de itens — convênios
    // com XML parametrizado (IPASGO hoje). resultado = resposta de
    // GET /tiss/lote/{n}/validar; xmlResultado = POST /tiss/lote/{n}/xml.
    const [tissAberto, setTissAberto] = useState(false);
    const [tissCarregando, setTissCarregando] = useState(false);
    const [tissResultado, setTissResultado] = useState(null);
    const [tissErro, setTissErro] = useState(null);
    const [xmlResultado, setXmlResultado] = useState(null);
    const [xmlCarregando, setXmlCarregando] = useState(false);
    const isTissLote = Number(selectedLote?.id_convenio || selectedConvenio) === 6;
    const [savingProtocolo, setSavingProtocolo] = useState(null);

    // Anexos por guia (OP19 — ConferenciaFaturamento IPASGO)
    const [showAnexosModal, setShowAnexosModal] = useState(false);
    const [anexosLote, setAnexosLote] = useState(null);
    const [anexosTexto, setAnexosTexto] = useState('');
    const [anexosPreview, setAnexosPreview] = useState(null);
    const [anexosResultado, setAnexosResultado] = useState(null);
    const [analisandoAnexos, setAnalisandoAnexos] = useState(false);
    const [criandoAnexos, setCriandoAnexos] = useState(false);
    const [anexosStatus, setAnexosStatus] = useState(null);
    const [loadingAnexosStatus, setLoadingAnexosStatus] = useState(false);
    const [reprocessandoAnexos, setReprocessandoAnexos] = useState(false);
    const [abortandoAnexos, setAbortandoAnexos] = useState(false);
    const [anexosTab, setAnexosTab] = useState('monitor'); // 'monitor' | 'novo'

    const pollRef = useRef(null);

    useEffect(() => {
        loadConvenios();
        return () => { if (pollRef.current) clearInterval(pollRef.current); };
    }, []);

    useEffect(() => {
        if (selectedConvenio) {
            loadLotes();
            loadFormConfig();
            tissApi.listarConfig(selectedConvenio)
                .then(list => setTissConfigConv((list || []).find(c => c.vigente) || null))
                .catch(() => setTissConfigConv(null));
        } else {
            setLotes([]);
            setFormConfig(null);
            setTissConfigConv(null);
        }
    }, [selectedConvenio]);

    // Strategy de criação de lote do convênio (número IPASGO × período Unimed)
    const loadFormConfig = async () => {
        try {
            const res = await api.get('/lotes/form-config', { params: { id_convenio: selectedConvenio } });
            const cfg = res.data;
            setFormConfig(cfg);
            // Auto-preenche o período da janela corrente (ex.: mensal fixo 18→17)
            if (cfg?.tipo_formulario === 'periodo' && cfg?.auto_periodo) {
                const brToIso = (s) => s.split('/').reverse().join('-');
                setNovoLoteForm((f) => ({
                    ...f,
                    data_ini: f.data_ini || brToIso(cfg.auto_periodo.data_ini),
                    data_fim: f.data_fim || brToIso(cfg.auto_periodo.data_fim),
                }));
            }
        } catch (e) {
            setFormConfig(null);
        }
    };

    // Auto-polling: every 60s when there are lotes in transitional states
    useEffect(() => {
        const hasTransitional = lotes.some(l => 
            ['Criando', 'Processando', 'Cancelando'].includes(l.status)
        );
        if (hasTransitional && selectedConvenio) {
            if (!pollRef.current) {
                pollRef.current = setInterval(async () => {
                    try {
                        const res = await api.get(`/lotes/?id_convenio=${selectedConvenio}`);
                        setLotes(res.data.data);
                    } catch (e) { /* silently retry */ }
                }, 60000); // 1 minuto
            }
        } else {
            if (pollRef.current) {
                clearInterval(pollRef.current);
                pollRef.current = null;
            }
        }
    }, [lotes, selectedConvenio]);

    const loadConvenios = async () => {
        try {
            const res = await api.get('/convenios/');
            setConvenios(res.data);
            if (res.data.length > 0) {
                // Tenta selecionar o IPASGO como default ou o primeiro
                const ipasgo = res.data.find(c => c.nome.toLowerCase().includes('ipasgo'));
                if (ipasgo) setSelectedConvenio(ipasgo.id_convenio.toString());
                else setSelectedConvenio(res.data[0].id_convenio.toString());
            }
        } catch (error) {
            alert("Erro ao carregar convênios");
        }
    };

    const loadLotes = async () => {
        setLoading(true);
        try {
            const res = await api.get(`/lotes/?id_convenio=${selectedConvenio}`);
            setLotes(res.data.data);
        } catch (error) {
            alert("Erro ao carregar lotes");
        } finally {
            setLoading(false);
        }
    };

    const handleCriarLote = async (e) => {
        e.preventDefault();
        const isPeriodo = formConfig?.tipo_formulario === 'periodo';
        try {
            const payload = {
                id_convenio: parseInt(selectedConvenio),
                cod_prestador: novoLoteForm.cod_prestador,
                data_fim: novoLoteForm.data_fim
            };
            if (isPeriodo) payload.data_inicio = novoLoteForm.data_ini || null;
            await api.post('/lotes/', payload);
            setShowNovoModal(false);
            setNovoLoteForm({ data_ini: '', data_fim: '', cod_prestador: '' });
            loadLotes(); // Triggers auto-polling via the useEffect above
        } catch (error) {
            alert(error.response?.data?.detail || "Erro ao criar lote");
        }
    };

    const handleCancelarLote = async (lote) => {
        // Cancelamento local (lote de período/Unimed) × via portal (lote de número/IPASGO)
        const isLocal = formConfig?.tipo_formulario === 'periodo';
        const detalhe = isLocal
            ? 'cancelamento LOCAL: itens serão bloqueados e conciliações revertidas (nenhum job no portal)'
            : 'será enviado o cancelamento ao portal do convênio (job OP14)';
        if (!window.confirm(`Tem certeza que deseja cancelar o Lote ${lote.numero_lote || lote.id_lote}?\n\nEsta ação ${detalhe}.`)) return;

        try {
            const res = await api.post(`/lotes/${lote.id_lote}/cancelar`, {
                cod_prestador: lote.cod_prestador
            });
            // A mensagem vem do backend: local ("Lote cancelado localmente...") × portal
            alert(res.data?.message || "Cancelamento processado.");
            loadLotes();
        } catch (error) {
            alert(error.response?.data?.detail || "Erro ao cancelar lote");
        }
    };

    const handleVerItens = async (lote) => {
        setSelectedLote(lote);
        setShowItensModal(true);
        setLoadingItens(true);
        setFiltroGuia('');
        setFiltroDetalhe('');
        setFiltroBeneficiario('');
        setFiltroStatusConf('');
        setFiltroAnexo('');
        setFiltroConciliacao('');
        // Painel TISS (E7): estado por modal — cada lote recomeça limpo
        setTissAberto(false);
        setTissResultado(null);
        setTissErro(null);
        setXmlResultado(null);
        try {
            const reqs = [api.get(`/lotes/${lote.id_lote}/faturamentos?limit=10000`)];
            if (selectedConvenio === '9' && profissionaisAmil.length === 0) {
                reqs.push(api.get('/agendamentos/profissionais?tipo=profissional').catch(() => ({ data: [] })));
            }
            const [res, profRes] = await Promise.all(reqs);
            setItensLote(res.data.data);
            if (profRes) {
                const list = Array.isArray(profRes.data) ? profRes.data : (profRes.data?.data || []);
                setProfissionaisAmil(list);
            }
        } catch (error) {
            alert("Erro ao carregar itens do lote");
        } finally {
            setLoadingItens(false);
        }
    };
    
    // Calculos do dashboard de itens
    const letraParaInt = { A: '67', P: '78', R: '82' };
    const filteredItens = itensLote.filter(item => {
        const matchGuia = item.Guia?.toLowerCase().includes(filtroGuia.toLowerCase()) || !filtroGuia;
        const matchDetalhe = item.detalheId?.toString().includes(filtroDetalhe) || !filtroDetalhe;
        const matchBenef = item.CodigoBeneficiario?.toLowerCase().includes(filtroBeneficiario.toLowerCase()) || !filtroBeneficiario;
        // Filtro de status: aceita a letra do novo portal (A/P/R/I/F) ou o inteiro legado
        const statusComoInt = item.status_conferencia && letraParaInt[item.status_conferencia]
            ? letraParaInt[item.status_conferencia]
            : item.StatusConferencia?.toString();
        const matchStatusConf = filtroStatusConf === ''
            || (['I', 'F'].includes(filtroStatusConf) ? item.status_conferencia === filtroStatusConf : statusComoInt === filtroStatusConf);
        const matchAnexo = filtroAnexo === ''
            || (filtroAnexo === 'com' ? Boolean(item.tem_anexo) : !item.tem_anexo);
        // Filtro de conciliação: mesmo critério do badge e do card "Conciliados"
        const matchConciliacao = filtroConciliacao === ''
            || (filtroConciliacao === 'sim'
                ? item.StatusConciliacao?.toLowerCase() === 'conciliado'
                : item.StatusConciliacao?.toLowerCase() !== 'conciliado');
        return matchGuia && matchDetalhe && matchBenef && matchStatusConf && matchAnexo && matchConciliacao;
    });

    const handleSort = (field) => {
        if (sortField === field) {
            setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortDirection('asc');
        }
    };

    const sortedItens = [...filteredItens].sort((a, b) => {
        if (!sortField) return 0;
        let valA, valB;
        if (sortField === 'nome') {
            valA = a.nome_beneficiario || '';
            valB = b.nome_beneficiario || '';
        } else if (sortField === 'data') {
            valA = a.dataRealizacao || '';
            valB = b.dataRealizacao || '';
        } else if (sortField === 'status_conf') {
            valA = a.StatusConferencia || 0;
            valB = b.StatusConferencia || 0;
        } else if (sortField === 'conciliacao') {
            valA = a.StatusConciliacao || '';
            valB = b.StatusConciliacao || '';
        } else if (sortField === 'anexo') {
            valA = a.tem_anexo ? 1 : 0;
            valB = b.tem_anexo ? 1 : 0;
        }

        if (typeof valA === 'string') {
            return sortDirection === 'asc' 
                ? valA.localeCompare(valB) 
                : valB.localeCompare(valA);
        } else {
            return sortDirection === 'asc'
                ? (valA > valB ? 1 : valA < valB ? -1 : 0)
                : (valB > valA ? 1 : valB < valA ? -1 : 0);
        }
    });

    const totalItens = filteredItens.length;
    const totalForaPrazo = filteredItens.filter(i => i.status_conferencia === 'F').length;
    const totalStatus67 = filteredItens.filter(i => i.StatusConferencia == 67).length;
    const totalValorConferidos = filteredItens.filter(i => i.StatusConferencia == 67).reduce((acc, i) => acc + (i.ValorProcedimento || 0), 0);
    const totalStatus78 = filteredItens.filter(i => i.StatusConferencia == 78 && i.status_conferencia !== 'F').length;
    const totalStatus82 = filteredItens.filter(i => i.StatusConferencia == 82).length;
    const totalConciliados = filteredItens.filter(i => i.StatusConciliacao?.toLowerCase() === 'conciliado').length;

    const handleExportExcel = () => {
        const statusLabel = (item) => {
            if (item.status_conferencia === 'I') return 'Inapto (sem data)';
            if (item.status_conferencia === 'F') return 'Fora do Prazo (expirado)';
            if (item.status_conferencia === 'A') return 'Aceito';
            if (item.status_conferencia === 'P') return 'Pendente';
            if (item.status_conferencia === 'R') return 'Recusado';
            return item.StatusConferencia == 67 ? 'Conferido' : item.StatusConferencia == 78 ? 'Não Conferido' : item.StatusConferencia == 82 ? 'Removido' : item.StatusConferencia;
        };
        const headers = isAmilLote
            ? ['Detalhe ID', 'Pedido (Guia)', 'Guia Prestador', 'Senha', 'Beneficiário', 'Nome', 'Data Realização', 'Hora Início', 'Hora Fim', 'Profissional', 'Cód. AMIL Prof.', 'Cód. Faturamento', 'Valor', 'Situação Portal', 'Status Conf.', 'Conciliação']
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
                item.cod_procedimento_fat || '',
                item.ValorProcedimento || 0,
                item.situacao_portal === 'DIGITADO' ? 'Digitação Concluída' : 'Em digitação',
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
        link.setAttribute('download', `lote_${selectedLote.numero_lote || selectedLote.id_lote}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleStatusClick = async (item) => {
        if (item.status_conferencia === 'I') {
            alert('Item Inapto (sem data de realização) — o status não pode ser alterado manualmente.');
            return;
        }
        if (item.status_conferencia === 'F') {
            alert('Guia com prazo de faturamento expirado no portal — o portal não permite mais nenhuma ação neste item.'
                + (item.portal_meta?.fora_prazo?.erro ? `\n\nPortal: ${item.portal_meta.fora_prazo.erro}` : ''));
            return;
        }
        let nextStatus;
        if (item.StatusConferencia == 78) nextStatus = 67;
        else if (item.StatusConferencia == 67) nextStatus = 82;
        else if (item.StatusConferencia == 82) nextStatus = 78;
        else nextStatus = 78;

        try {
            await api.put(`/lotes/itens/${item.id}`, {
                status_conferencia: nextStatus,
                auto_envio: autoEnvio
            });
            setItensLote(prev => prev.map(i => i.id === item.id
                ? { ...i, StatusConferencia: nextStatus, status_conferencia: ({ 67: 'A', 78: 'P', 82: 'R' })[nextStatus] || i.status_conferencia }
                : i));
        } catch (e) {
            alert(e.response?.data?.detail || "Erro ao atualizar status");
        }
    };

    const formatDateDisplay = (dateStr) => {
        if (!dateStr) return '-';
        const cleanDate = dateStr.split('T')[0];
        const parts = cleanDate.split('-');
        if (parts.length === 3) {
            return `${parts[2]}-${parts[1]}-${parts[0]}`;
        }
        return dateStr;
    };

    const handleSaveInlineDate = async (item, newDateVal) => {
        setEditingDateItemId(null);
        if (newDateVal === item.dataRealizacao) return;

        if (newDateVal && !/^\d{4}-\d{2}-\d{2}$/.test(newDateVal)) {
            alert("Formato inválido. Use AAAA-MM-DD.");
            return;
        }

        try {
            await api.put(`/lotes/itens/${item.id}`, { 
                data_realizacao: newDateVal || null,
                auto_envio: autoEnvio
            });
            setItensLote(prev => prev.map(i => i.id === item.id ? { ...i, dataRealizacao: newDateVal } : i));
        } catch (e) {
            alert(e.response?.data?.detail || "Erro ao atualizar data");
        }
    };

    const handleSaveAmilCampo = async (item, patch, localPatch) => {
        try {
            await api.put(`/lotes/itens/${item.id}`, patch);
            setItensLote(prev => prev.map(i => i.id === item.id ? { ...i, ...localPatch } : i));
        } catch (e) {
            alert(e.response?.data?.detail || "Erro ao salvar alteração do item");
        }
    };

    const handleEnviarAmil = async (itemIds = null) => {
        if (!selectedLote) return;
        setEnviandoAmil(true);
        try {
            const res = await api.post(`/lotes/${selectedLote.id_lote}/enviar-amil`, {
                item_ids: itemIds
            });
            alert(res.data?.message || "Itens validados com sucesso!");
        } catch (e) {
            const det = e.response?.data?.detail;
            if (det && typeof det === 'object' && det.invalidos) {
                const resumo = det.invalidos.slice(0, 5).map(x => `Guia ${x.guia}: falta ${x.faltantes.join(', ')}`).join('\n');
                alert(`${det.message}\n\n${resumo}`);
            } else {
                alert(typeof det === 'string' ? det : "Erro ao validar itens para envio AMIL.");
            }
        } finally {
            setEnviandoAmil(false);
        }
    };

    const handleSendOP7 = async (item) => {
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
            await api.put(`/lotes/itens/${item.id}`, {
                auto_envio: true
            });
            alert(`Job de conferência (OP18) enviado com sucesso para o item ${item.detalheId}!`);
        } catch (e) {
            alert(e.response?.data?.detail || "Erro ao enviar Job de conferência (OP18)");
        }
    };

    const handleSaveProtocolo = async (lote) => {
        const protocolo = (protocoloEdit[lote.id_lote] ?? lote.protocolo ?? '').toString().trim();
        if (!protocolo) {
            alert('Informe o protocolo (capa) do lote no portal.');
            return;
        }
        setSavingProtocolo(lote.id_lote);
        try {
            await api.put(`/lotes/${lote.id_lote}/protocolo`, { protocolo });
            setProtocoloEdit(prev => ({ ...prev, [lote.id_lote]: '' }));
            await loadLotes();
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao salvar protocolo.');
        } finally {
            setSavingProtocolo(null);
        }
    };

    // ── Anexos por guia (OP19): o PDF é nomeado ...<senha11>.pdf; a guia são os
    // 8 primeiros dígitos da senha. O backend valida e cria 1 job por arquivo.
    const carregarStatusAnexos = async (loteId, silent = false) => {
        if (!silent) setLoadingAnexosStatus(true);
        try {
            const res = await api.get(`/lotes/${loteId}/anexos/status`);
            setAnexosStatus(res.data);
            return res.data;
        } catch (e) {
            if (!silent) console.error("Erro ao carregar status dos anexos:", e);
            return null;
        } finally {
            if (!silent) setLoadingAnexosStatus(false);
        }
    };

    const handleAbrirAnexos = async (lote) => {
        setAnexosLote(lote);
        setAnexosTexto('');
        setAnexosPreview(null);
        setAnexosResultado(null);
        setAnexosStatus(null);
        setShowAnexosModal(true);
        const data = await carregarStatusAnexos(lote.id_lote);
        if (data && data.total > 0) {
            setAnexosTab('monitor');
        } else {
            setAnexosTab('novo');
        }
    };

    // Polling em tempo real enquanto o modal de anexos estiver aberto e houver jobs na fila
    useEffect(() => {
        if (!showAnexosModal || !anexosLote) return;
        const interval = setInterval(async () => {
            await carregarStatusAnexos(anexosLote.id_lote, true);
        }, 4000);
        return () => clearInterval(interval);
    }, [showAnexosModal, anexosLote]);

    const handleAnalisarAnexos = async () => {
        const caminhos = anexosTexto.split('\n').map(c => c.trim()).filter(Boolean);
        if (caminhos.length === 0) {
            alert('Informe ao menos um caminho de arquivo (um por linha).');
            return;
        }
        setAnalisandoAnexos(true);
        setAnexosResultado(null);
        try {
            const res = await api.post(`/lotes/${anexosLote.id_lote}/anexos/analisar`, { caminhos });
            setAnexosPreview(res.data);
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao analisar caminhos.');
        } finally {
            setAnalisandoAnexos(false);
        }
    };

    const handleCriarAnexos = async () => {
        const caminhos = (anexosPreview?.data || []).filter(d => d.valido).map(d => d.caminho);
        if (caminhos.length === 0) {
            alert('Nenhum caminho válido para criar jobs. Use "Analisar" primeiro.');
            return;
        }
        if (!window.confirm(`Criar ${caminhos.length} job(s) de upload de anexo (OP19)?`)) return;
        setCriandoAnexos(true);
        try {
            const res = await api.post(`/lotes/${anexosLote.id_lote}/anexos`, { caminhos });
            setAnexosResultado(res.data);
            setAnexosPreview(null);
            setAnexosTexto('');
            setAnexosTab('monitor');
            await carregarStatusAnexos(anexosLote.id_lote);
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao criar jobs de anexo.');
        } finally {
            setCriandoAnexos(false);
        }
    };

    const handleReprocessarAnexos = async (jobIds = null) => {
        if (!anexosLote) return;
        const msg = jobIds
            ? `Reenviar ${jobIds.length} job(s) de anexo para reprocessamento?`
            : `Reenviar todos os anexos pendentes/abortados deste lote para reprocessamento?`;
        if (!window.confirm(msg)) return;

        setReprocessandoAnexos(true);
        try {
            const payload = jobIds ? { job_ids: jobIds } : {};
            const res = await api.post(`/lotes/${anexosLote.id_lote}/anexos/reprocessar`, payload);
            alert(res.data?.message || "Jobs reenviados para a fila de reprocessamento!");
            await carregarStatusAnexos(anexosLote.id_lote);
        } catch (e) {
            alert(e.response?.data?.detail || "Erro ao reprocessar anexos.");
        } finally {
            setReprocessandoAnexos(false);
        }
    };

    const handleAbortarAnexos = async () => {
        if (!anexosLote) return;
        if (!window.confirm("Deseja abortar imediatamente a fila de envio de anexos deste lote?\n\nOs arquivos ficarão sinalizados como pendentes para reprocessamento posterior.")) return;

        setAbortandoAnexos(true);
        try {
            const res = await api.post(`/lotes/${anexosLote.id_lote}/anexos/abortar`);
            alert(res.data?.message || "Fila de envio de anexos abortada.");
            await carregarStatusAnexos(anexosLote.id_lote);
        } catch (e) {
            alert(e.response?.data?.detail || "Erro ao abortar fila de anexos.");
        } finally {
            setAbortandoAnexos(false);
        }
    };

    // Sincronização de UM lote (ícone Sincronizar): cria o job correspondente
    // ao convênio (rotina_sync da strategy — ex. Unimed=4, IPASGO=6), com os
    // parâmetros DAQUELE lote. Convênios sem rotina de sincronização ficam com
    // o botão desabilitado.
    const handleSyncLote = async (lote) => {
        if (!lote) return;
        const rotina = formConfig?.rotina_sync;
        if (!rotina) {
            alert('Não há rotina de sincronização configurada para este convênio.');
            return;
        }

        let params;
        if (formConfig?.tipo_formulario === 'periodo') {
            if (selectedConvenio === '9') {
                const dataIniIso = (lote.data_inicio || '').split('T')[0];
                const dataFimIso = (lote.data_fim || '').split('T')[0];
                if (!dataIniIso || !dataFimIso) {
                    alert('Lote sem período definido.');
                    return;
                }
                params = {
                    data_ini: dataIniIso,
                    data_fim: dataFimIso,
                    id_lote_interno: lote.id_lote,
                    situacoes: ['NAO_DIGITADO', 'DIGITADO']
                };
            } else {
                // Lote por PERÍODO (ex. Unimed): job com o intervalo do lote; o
                // backend valida que o intervalo permeia apenas este lote e o vincula.
                const isoToBr = (s) => (s || '').split('T')[0].split('-').reverse().join('/');
                const dataIni = isoToBr(lote.data_inicio);
                const dataFim = isoToBr(lote.data_fim);
                if (!dataIni || !dataFim) {
                    alert('Lote sem período definido.');
                    return;
                }
                params = { data_ini: dataIni, data_fim: dataFim, guia: '' };
            }
        } else {
            // Lote por NÚMERO (ex. IPASGO): job com o número do lote no portal.
            if (!lote.numero_lote) {
                alert("Lote ainda não possui número oficial. Aguarde a criação.");
                return;
            }
            params = { numero_lote: lote.numero_lote, codigoPrestador: lote.cod_prestador };
            if (formConfig?.requer_protocolo) {
                // Novo portal ConferenciaFaturamento: endereçado por protocolo (capa)
                if (!lote.protocolo) {
                    alert('Informe e salve o Protocolo do lote antes de sincronizar (novo portal de Conferência do IPASGO).');
                    return;
                }
                params.protocolo = lote.protocolo;
                params.id_lote_interno = lote.id_lote;
            }
        }

        try {
            await api.post('/jobs/', {
                type: 'single',
                id_convenio: parseInt(selectedConvenio),
                rotina,
                params: JSON.stringify(params)
            });
            alert('Sincronização solicitada para o lote. Os itens serão atualizados conforme o processamento.');
            loadLotes();
        } catch (error) {
            alert(error.response?.data?.detail || 'Erro ao solicitar sincronização.');
        }
    };

    const handleSyncItens = async () => {
        await handleSyncLote(selectedLote);
        setShowItensModal(false);
    };

    // ── Checklist TISS pré-lote (plano E7; serviço E6.4, read-only) ──
    const abrirChecklistTiss = async () => {
        if (!selectedLote?.numero_lote) {
            alert('Lote ainda sem número oficial — o checklist TISS usa o nº do lote no portal.');
            return;
        }
        if (tissAberto && tissResultado) { setTissAberto(false); return; }
        setTissAberto(true);
        setTissCarregando(true);
        setTissErro(null);
        setTissResultado(null);
        setXmlResultado(null);
        try {
            const res = await tissApi.validarLote(selectedLote.numero_lote, Number(selectedLote.id_convenio || selectedConvenio));
            setTissResultado(res);
        } catch (e) {
            setTissErro(e.response?.data?.detail || e.message || 'Erro ao validar o lote (checklist TISS).');
        } finally {
            setTissCarregando(false);
        }
    };

    // ── Geração de XML TISS (plano E7; serviço E6.5, adapter por versão) ──
    const gerarXmlTiss = async (forcar = false) => {
        if (!selectedLote?.numero_lote) {
            alert('Lote ainda sem número oficial — o XML TISS usa o nº do lote no portal.');
            return;
        }
        setXmlCarregando(true);
        setXmlResultado(null);
        try {
            const res = await tissApi.gerarXmlLote(
                selectedLote.numero_lote,
                Number(selectedLote.id_convenio || selectedConvenio),
                null, forcar
            );
            if (res?.arquivos?.length) {
                setXmlResultado(res);
                if (!tissAberto) setTissAberto(true);
            } else if (res && res.apto === false) {
                // Checklist reprova e não gerou: oferecer geração de diagnóstico
                setTissResultado(res);
                if (!tissAberto) setTissAberto(true);
                const reprovadas = (res.validacoes || []).filter(v => !v.ok).map(v => `${v.codigo}: ${v.detalhe}`).join('\n');
                if (window.confirm(`O checklist TISS reprova este lote:\n${reprovadas}\n\nGerar XML mesmo assim (diagnóstico, sem envio)?`)) {
                    return gerarXmlTiss(true);
                }
            }
        } catch (e) {
            setTissErro(e.response?.data?.detail || e.message || 'Erro ao gerar o XML TISS.');
            if (!tissAberto) setTissAberto(true);
        } finally {
            setXmlCarregando(false);
        }
    };

    const handleConferirTodos = async () => {
        // Inaptos (sem data de realização) e Fora do Prazo (guia expirada no
        // portal — "Nenhuma ação é permitida") ficam de fora da conferência
        const itensPendentes = filteredItens.filter(i => i.StatusConferencia !== 67 && !['I', 'F'].includes(i.status_conferencia));
        const inaptosIgnorados = filteredItens.filter(i => i.status_conferencia === 'I').length;
        const foraPrazoIgnorados = filteredItens.filter(i => i.status_conferencia === 'F').length;
        if (itensPendentes.length === 0) {
            alert('Todos os itens elegíveis já estão conferidos.');
            return;
        }
        const confirmado = window.confirm(
            `Confirmar "Conferido" para ${itensPendentes.length} item(ns)?\n` +
            (inaptosIgnorados > 0 ? `${inaptosIgnorados} item(ns) Inapto(s) serão ignorados (sem job).\n` : '') +
            (foraPrazoIgnorados > 0 ? `${foraPrazoIgnorados} item(ns) Fora do Prazo serão ignorados (portal não permite ação).\n` : '') +
            (autoEnvio ? 'Jobs de conferência (OP18) serão criados automaticamente para cada item.' : 'Apenas atualiza o status local (ative Envio Automático para criar Jobs OP18).')
        );
        if (!confirmado) return;

        setConferindoTodos(true);
        try {
            const { data } = await api.post(`/lotes/${selectedLote.id_lote}/itens/acao-lote`, {
                item_ids: itensPendentes.map(i => i.id),
                status_conferencia: 67,
                auto_envio: autoEnvio
            });
            const idsAtualizados = new Set(data.atualizados_ids || []);
            setItensLote(prev => prev.map(i => idsAtualizados.has(i.id)
                ? { ...i, StatusConferencia: 67, status_conferencia: 'A' } : i));
            const totalInaptos = inaptosIgnorados + (data.ignorados_inaptos || 0);
            const totalForaPrazo = foraPrazoIgnorados + (data.ignorados_fora_prazo || 0);
            alert(`Concluído! ${data.atualizados || 0} item(ns) conferido(s).` +
                (totalInaptos > 0 ? `\n${totalInaptos} Inapto(s) ignorado(s) — sem job criado.` : '') +
                (totalForaPrazo > 0 ? `\n${totalForaPrazo} Fora do Prazo ignorado(s) — portal não permite ação.` : '') +
                (autoEnvio ? `\n${data.jobs_criados || 0} job(s) de conferência (OP18) criado(s).` : ''));
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao conferir itens em lote.');
        } finally {
            setConferindoTodos(false);
        }
    };

    const handleRemoverTodos = async () => {
        const itensElegiveis = filteredItens.filter(i => i.StatusConferencia !== 82 && !['I', 'F', 'R'].includes(i.status_conferencia));
        const inaptosIgnorados = filteredItens.filter(i => i.status_conferencia === 'I').length;
        const foraPrazoIgnorados = filteredItens.filter(i => i.status_conferencia === 'F').length;
        if (itensElegiveis.length === 0) {
            alert('Nenhum item elegível para remover nos filtros atuais.');
            return;
        }
        const confirmado = window.confirm(
            `Confirmar "Removido / Recusado" para ${itensElegiveis.length} item(ns) filtrado(s)?\n` +
            (inaptosIgnorados > 0 ? `${inaptosIgnorados} item(ns) Inapto(s) serão ignorados (sem job).\n` : '') +
            (foraPrazoIgnorados > 0 ? `${foraPrazoIgnorados} item(ns) Fora do Prazo serão ignorados (portal não permite ação).\n` : '') +
            (autoEnvio ? 'Jobs de recusa/remoção (OP18) serão criados automaticamente para cada item.' : 'Apenas atualiza o status local (ative Envio Automático para criar Jobs OP18).')
        );
        if (!confirmado) return;

        setRemovendoTodos(true);
        try {
            const { data } = await api.post(`/lotes/${selectedLote.id_lote}/itens/acao-lote`, {
                item_ids: itensElegiveis.map(i => i.id),
                status_conferencia: 82,
                auto_envio: autoEnvio
            });
            const idsAtualizados = new Set(data.atualizados_ids || []);
            setItensLote(prev => prev.map(i => idsAtualizados.has(i.id)
                ? { ...i, StatusConferencia: 82, status_conferencia: 'R' } : i));
            const totalInaptos = inaptosIgnorados + (data.ignorados_inaptos || 0);
            const totalForaPrazo = foraPrazoIgnorados + (data.ignorados_fora_prazo || 0);
            alert(`Concluído! ${data.atualizados || 0} item(ns) marcado(s) como Removido.` +
                (totalInaptos > 0 ? `\n${totalInaptos} Inapto(s) ignorado(s) — sem job criado.` : '') +
                (totalForaPrazo > 0 ? `\n${totalForaPrazo} Fora do Prazo ignorado(s) — portal não permite ação.` : '') +
                (autoEnvio ? `\n${data.jobs_criados || 0} job(s) de remoção (OP18) criado(s).` : ''));
        } catch (e) {
            alert(e.response?.data?.detail || 'Erro ao remover itens em lote.');
        } finally {
            setRemovendoTodos(false);
        }
    };

    return (
        <div className="flex flex-col h-full bg-slate-900 rounded-xl border border-slate-800 overflow-hidden shadow-2xl">
            {/* Header */}
            <div className="p-6 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary/10 rounded-lg text-primary">
                        <Layers size={24} />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-slate-100">Gestão de Lotes de Faturamento</h1>
                        <p className="text-sm text-slate-400">Crie, cancele e analise lotes de faturamento por convênio.</p>
                    </div>
                </div>
                
                <div className="flex items-center gap-4">
                    {tissConfigConv && (
                        <span
                            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono bg-sky-500/15 text-sky-300 border border-sky-500/30"
                            title={`Versão TISS vigente para este convênio desde ${tissConfigConv.vigencia_inicio}`}
                        >
                            <FileCode2 size={13} /> TISS {tissConfigConv.versao_tiss}
                            {tissConfigConv.politica_guia ? ` · ${tissConfigConv.politica_guia}` : ''}
                        </span>
                    )}
                    <select
                        value={selectedConvenio}
                        onChange={(e) => setSelectedConvenio(e.target.value)}
                        className="bg-slate-800 border-slate-700 text-slate-200 text-sm rounded-lg focus:ring-primary focus:border-primary px-3 py-2"
                    >
                        <option value="">Selecione um Convênio</option>
                        {convenios.map(c => (
                            <option key={c.id_convenio} value={c.id_convenio}>{c.nome}</option>
                        ))}
                    </select>

                    <button
                        onClick={() => {
                            // Pré-preenche a janela corrente (mensal fixo, ex. 18→17)
                            if (formConfig?.tipo_formulario === 'periodo' && formConfig?.auto_periodo) {
                                const brToIso = (s) => s.split('/').reverse().join('-');
                                setNovoLoteForm((f) => ({
                                    ...f,
                                    data_ini: formConfig.auto_periodo.data_ini ? brToIso(formConfig.auto_periodo.data_ini) : f.data_ini,
                                    data_fim: formConfig.auto_periodo.data_fim ? brToIso(formConfig.auto_periodo.data_fim) : f.data_fim,
                                }));
                            }
                            setShowNovoModal(true);
                        }}
                        disabled={!selectedConvenio}
                        className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 text-sm font-medium"
                    >
                        <Plus size={16} /> Novo Lote
                    </button>
                    <button
                        onClick={loadLotes}
                        className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
                        title="Atualizar Lotes"
                    >
                        <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-auto p-6">
                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden">
                    <table className="w-full text-left text-sm text-slate-300">
                        <thead className="text-xs uppercase bg-slate-800/80 text-slate-400 font-semibold border-b border-slate-700">
                            <tr>
                                <th className="px-6 py-4">ID Interno</th>
                                <th className="px-6 py-4">Número Lote</th>
                                {formConfig?.requer_protocolo && <th className="px-6 py-4">Protocolo</th>}
                                <th className="px-6 py-4">Prestador</th>
                                <th className="px-6 py-4">Status</th>
                                <th className="px-6 py-4">Período</th>
                                <th className="px-6 py-4 text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-700/50">
                            {lotes.length === 0 ? (
                                <tr>
                                    <td colSpan={formConfig?.requer_protocolo ? "7" : "6"} className="px-6 py-8 text-center text-slate-500">
                                        Nenhum lote encontrado para este convênio.
                                    </td>
                                </tr>
                            ) : lotes.map((lote) => (
                                <tr key={lote.id_lote} className="hover:bg-slate-700/20 transition-colors">
                                    <td className="px-6 py-4 font-mono text-xs">{lote.id_lote}</td>
                                    <td className="px-6 py-4 font-medium text-slate-200">
                                        {lote.numero_lote ? lote.numero_lote : <span className="text-slate-500 italic">Pendente...</span>}
                                    </td>
                                    {formConfig?.requer_protocolo && (
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="text"
                                                    inputMode="numeric"
                                                    placeholder="ex.: 899116"
                                                    value={protocoloEdit[lote.id_lote] ?? lote.protocolo ?? ''}
                                                    onChange={(e) => setProtocoloEdit(prev => ({ ...prev, [lote.id_lote]: e.target.value.replace(/\D/g, '') }))}
                                                    className="w-28 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-200 text-sm focus:outline-none focus:border-primary"
                                                    title="Protocolo/capa do lote no novo portal de Conferência (usado na importação)"
                                                />
                                                {(protocoloEdit[lote.id_lote] ?? '') !== (lote.protocolo ?? '') && (
                                                    <button
                                                        onClick={() => handleSaveProtocolo(lote)}
                                                        disabled={savingProtocolo === lote.id_lote}
                                                        className="px-2 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 rounded text-xs transition-colors disabled:opacity-50"
                                                    >
                                                        Salvar
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    )}
                                    <td className="px-6 py-4">{lote.cod_prestador}</td>
                                    <td className="px-6 py-4">
                                        <span className={`px-2 py-1 rounded-full text-xs font-medium border inline-flex items-center gap-1 ${
                                            lote.status === 'Aberto' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                                            lote.status === 'Cancelado' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                                            ['Criando', 'Processando', 'Cancelando'].includes(lote.status) ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
                                            'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'
                                        }`}>
                                            {['Criando', 'Processando', 'Cancelando'].includes(lote.status) && (
                                                <RefreshCw size={12} className="animate-spin" />
                                            )}
                                            {lote.status}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4">
                                        {lote.data_inicio
                                            ? `${lote.data_inicio.split('T')[0].split('-').reverse().join('/')} a ${lote.data_fim ? lote.data_fim.split('T')[0].split('-').reverse().join('/') : '-'}`
                                            : (lote.data_fim ? lote.data_fim.split('T')[0].split('-').reverse().join('/') : '-')}
                                    </td>
                                    <td className="px-6 py-4 text-right flex justify-end gap-2">
                                        <button
                                            onClick={() => handleSyncLote(lote)}
                                            disabled={!formConfig?.rotina_sync
                                                || (formConfig?.tipo_formulario === 'periodo' ? !lote.data_inicio : !lote.numero_lote)
                                                || (formConfig?.requer_protocolo && !lote.protocolo)
                                                || ['Cancelado', 'Cancelando'].includes(lote.status)}
                                            className="p-2 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded text-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center"
                                            title={(() => {
                                                if (!formConfig?.rotina_sync) return 'Sincronizar — sem rotina de sincronização para este convênio';
                                                if (formConfig?.tipo_formulario === 'periodo') {
                                                    const br = (s) => (s || '').split('T')[0].split('-').reverse().join('/');
                                                    return `Sincronizar — job de importação do período ${br(lote.data_inicio)} a ${br(lote.data_fim)}`;
                                                }
                                                return 'Sincronizar — job de atualização dos itens do lote';
                                            })()}
                                        >
                                            <RefreshCw size={15} />
                                        </button>
                                        {formConfig?.requer_protocolo && (
                                            <button
                                                onClick={() => handleAbrirAnexos(lote)}
                                                disabled={!lote.protocolo || ['Cancelado', 'Cancelando'].includes(lote.status)}
                                                className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 rounded text-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                                                title={lote.protocolo
                                                    ? `Anexar PDFs por guia (OP19) — arquivo nomeado com a senha da guia (…senha11.pdf)`
                                                    : 'Anexos — grave o protocolo do lote primeiro'}
                                            >
                                                <Paperclip size={14} /> Anexos
                                            </button>
                                        )}
                                        {(tissConfigConv || Number(selectedConvenio) === 6) && (
                                            <button
                                                onClick={() => navigate(`/faturamento/lotes/${lote.id_lote}/itens?tiss=1`)}
                                                disabled={!lote.numero_lote || ['Cancelado', 'Cancelando'].includes(lote.status)}
                                                className="px-3 py-1.5 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/25 rounded text-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                                                title={lote.numero_lote
                                                    ? 'Abrir Checklist Pré-Lote TISS (V1–V9) e Gerador de XML TISS'
                                                    : 'Aguarde o número oficial do lote no portal para validar o TISS'}
                                            >
                                                <ShieldCheck size={14} /> TISS / XML
                                            </button>
                                        )}
                                        <button
                                            onClick={() => navigate(`/faturamento/lotes/${lote.id_lote}/itens`)}
                                            className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded text-xs transition-colors flex items-center gap-1"
                                        >
                                            <Search size={14} /> Itens
                                        </button>
                                        <button
                                            onClick={() => handleCancelarLote(lote)}
                                            disabled={lote.status === 'Cancelado' || lote.status === 'Cancelando'}
                                            className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                                        >
                                            <XCircle size={14} /> Cancelar
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal Novo Lote */}
            {showNovoModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-md shadow-2xl overflow-hidden">
                        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-800/50">
                            <h3 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
                                <Plus size={18} className="text-primary" /> Criar Novo Lote
                            </h3>
                            <button onClick={() => setShowNovoModal(false)} className="text-slate-400 hover:text-white">
                                <X size={20} />
                            </button>
                        </div>
                        <form onSubmit={handleCriarLote} className="p-6 space-y-4">
                            {formConfig?.tipo_formulario === 'periodo' && formConfig?.lote_periodo_tipo === 'mensal_fixo' && (
                                <div className="text-xs text-slate-400 bg-slate-800/60 border border-slate-700/60 rounded-lg px-3 py-2">
                                    Período mensal fixo: dia {formConfig.lote_dia_inicio} a {formConfig.lote_dia_fim}.
                                    A janela corrente é pré-preenchida (ajustável).
                                </div>
                            )}
                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-1">Código Prestador</label>
                                <input
                                    type="text"
                                    required
                                    value={novoLoteForm.cod_prestador}
                                    onChange={(e) => setNovoLoteForm({...novoLoteForm, cod_prestador: e.target.value})}
                                    className="w-full bg-slate-800 border-slate-700 text-slate-200 rounded-lg focus:ring-primary focus:border-primary px-3 py-2 text-sm"
                                    placeholder="Ex: 00632-2"
                                />
                            </div>
                            {formConfig?.tipo_formulario === 'periodo' ? (
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-1">Início do Lote</label>
                                        <input
                                            type="date"
                                            required
                                            value={novoLoteForm.data_ini}
                                            onChange={(e) => setNovoLoteForm({...novoLoteForm, data_ini: e.target.value})}
                                            className="w-full bg-slate-800 border-slate-700 text-slate-200 rounded-lg focus:ring-primary focus:border-primary px-3 py-2 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-1">Fim do Lote</label>
                                        <input
                                            type="date"
                                            required
                                            value={novoLoteForm.data_fim}
                                            onChange={(e) => setNovoLoteForm({...novoLoteForm, data_fim: e.target.value})}
                                            className="w-full bg-slate-800 border-slate-700 text-slate-200 rounded-lg focus:ring-primary focus:border-primary px-3 py-2 text-sm"
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-1">Data Fim da Competência</label>
                                    <input
                                        type="date"
                                        required
                                        value={novoLoteForm.data_fim}
                                        onChange={(e) => setNovoLoteForm({...novoLoteForm, data_fim: e.target.value})}
                                        className="w-full bg-slate-800 border-slate-700 text-slate-200 rounded-lg focus:ring-primary focus:border-primary px-3 py-2 text-sm"
                                    />
                                </div>
                            )}
                            {formConfig?.tipo_formulario === 'periodo' && (
                                <p className="text-xs text-slate-500">
                                    O lote é criado vazio — o job de importação (OP4) nasce ao clicar em
                                    <strong> Sincronizar</strong> no lote (usa o intervalo do lote) ou pelo módulo
                                    Importações. Todos os itens do filtro serão vinculados ao lote, mesmo sessões
                                    com data anterior ao início.
                                </p>
                            )}
                            <div className="pt-4 flex justify-end gap-3 border-t border-slate-800 mt-6">
                                <button type="button" onClick={() => setShowNovoModal(false)} className="px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 rounded-lg">Cancelar</button>
                                <button type="submit" className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark">Criar Lote</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Ver Itens */}
            {showItensModal && selectedLote && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="bg-slate-900 border border-slate-700 rounded-xl w-11/12 max-w-7xl shadow-2xl overflow-hidden flex flex-col h-[85vh]">
                        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-800/50 shrink-0">
                            <div>
                                <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                                    <Layers size={18} className="text-indigo-400" />
                                    Itens do Lote
                                </h2>
                                <p className="text-xs text-slate-400 mt-1">Status do Lote: {selectedLote.status}</p>
                            </div>
                            <div className="flex items-center gap-4">
                                <button
                                    onClick={() => setAutoEnvio(!autoEnvio)}
                                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors ${autoEnvio ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/50' : 'bg-slate-800 text-slate-400 border border-slate-700 hover:bg-slate-700'}`}
                                    title="Envio automático de atualizações via API"
                                >
                                    {autoEnvio ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                                    Envio Automático
                                </button>
                                <button
                                    onClick={handleExportExcel}
                                    disabled={filteredItens.length === 0}
                                    className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 rounded border border-emerald-500/30 text-xs transition-colors disabled:opacity-50"
                                    title="Exportar para CSV/Excel"
                                >
                                    <Download size={14} /> Exportar
                                </button>
                                {isTissLote && (
                                    <>
                                        <button
                                            onClick={abrirChecklistTiss}
                                            disabled={tissCarregando || !selectedLote?.numero_lote}
                                            className="flex items-center gap-2 px-3 py-1.5 bg-sky-500/20 text-sky-400 hover:bg-sky-500/30 rounded border border-sky-500/30 text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                            title="Checklist TISS pré-lote (V1–V9): versão, registro ANS, CNES, cronologia, senha, beneficiário, TUSS — leitura apenas"
                                        >
                                            {tissCarregando ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                                            {tissCarregando ? 'Validando...' : 'Checklist TISS'}
                                        </button>
                                        <button
                                            onClick={() => gerarXmlTiss(false)}
                                            disabled={xmlCarregando || !selectedLote?.numero_lote}
                                            className="flex items-center gap-2 px-3 py-1.5 bg-violet-500/20 text-violet-400 hover:bg-violet-500/30 rounded border border-violet-500/30 text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                            title="Gerar XML TISS do lote (adapter pela versão vigente do convênio; valida XSD)"
                                        >
                                            {xmlCarregando ? <Loader2 size={14} className="animate-spin" /> : <FileCode2 size={14} />}
                                            {xmlCarregando ? 'Gerando...' : 'Gerar XML'}
                                        </button>
                                    </>
                                )}
                                {isAmilLote && (
                                    <button
                                        onClick={() => handleEnviarAmil(filteredItens.map(i => i.id))}
                                        disabled={enviandoAmil || filteredItens.length === 0}
                                        className="flex items-center gap-2 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-xs font-medium transition-colors disabled:opacity-50"
                                        title="Validar campos obrigatórios (data, início, fim, profissional e código de faturamento) e preparar envio em lote AMIL"
                                    >
                                        <Send size={14} /> {enviandoAmil ? 'Validando...' : `Enviar em Lote (${filteredItens.length})`}
                                    </button>
                                )}
                                <button
                                    onClick={handleConferirTodos}
                                    disabled={conferindoTodos || removendoTodos || filteredItens.filter(i => i.StatusConferencia !== 67 && !['I', 'F'].includes(i.status_conferencia)).length === 0}
                                    className="flex items-center gap-2 px-3 py-1.5 bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 rounded border border-emerald-600/30 text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                    title={`Marcar todos os itens visíveis como Conferido (Inaptos e Fora do Prazo ficam de fora)${autoEnvio ? ' e criar Jobs OP18' : ''}`}
                                >
                                    {conferindoTodos ? (
                                        <RefreshCw size={14} className="animate-spin" />
                                    ) : (
                                        <CheckCircle size={14} />
                                    )}
                                    {conferindoTodos ? 'Conferindo...' : `Conferir todos (${filteredItens.filter(i => i.StatusConferencia !== 67 && !['I', 'F'].includes(i.status_conferencia)).length})`}
                                </button>
                                {Number(selectedLote?.id_convenio || selectedConvenio) === 6 && (
                                    <button
                                        onClick={handleRemoverTodos}
                                        disabled={removendoTodos || conferindoTodos || filteredItens.filter(i => i.StatusConferencia !== 82 && !['I', 'F', 'R'].includes(i.status_conferencia)).length === 0}
                                        className="flex items-center gap-2 px-3 py-1.5 bg-red-600/20 text-red-400 hover:bg-red-600/30 rounded border border-red-600/30 text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        title={`Marcar todos os itens filtrados como Removido/Recusado (Inaptos e Fora do Prazo ficam de fora)${autoEnvio ? ' e criar Jobs OP18' : ''}`}
                                    >
                                        {removendoTodos ? (
                                            <RefreshCw size={14} className="animate-spin" />
                                        ) : (
                                            <XCircle size={14} />
                                        )}
                                        {removendoTodos ? 'Removendo...' : `Remover todos (${filteredItens.filter(i => i.StatusConferencia !== 82 && !['I', 'F', 'R'].includes(i.status_conferencia)).length})`}
                                    </button>
                                )}
                                <button
                                    onClick={handleSyncItens}
                                    disabled={!formConfig?.rotina_sync
                                        || (formConfig?.tipo_formulario === 'periodo' ? !selectedLote.data_inicio : !selectedLote.numero_lote)}
                                    className="flex items-center gap-2 px-3 py-1.5 bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30 rounded border border-indigo-500/30 text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                    title="Sincronizar — cria o job correspondente a este lote no worker"
                                >
                                    <RefreshCw size={14} /> Sincronizar
                                </button>
                                <button onClick={() => setShowItensModal(false)} className="text-slate-400 hover:text-white p-1">
                                    <X size={20} />
                                </button>
                            </div>
                        </div>
                        {/* ── Painel TISS (E7): checklist V1–V9 + resultado do XML ── */}
                        {tissAberto && isTissLote && (
                            <div className="bg-slate-950/70 border-b border-slate-800 p-4 shrink-0 max-h-64 overflow-y-auto">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                                        <ShieldCheck size={13} className="text-sky-400" /> Checklist TISS — lote nº {selectedLote.numero_lote}
                                    </span>
                                    <button onClick={() => setTissAberto(false)} className="text-slate-500 hover:text-slate-300 p-0.5" title="Fechar painel">
                                        <X size={14} />
                                    </button>
                                </div>
                                {tissCarregando && (
                                    <div className="text-xs text-slate-400 flex items-center gap-2 py-2">
                                        <Loader2 size={13} className="animate-spin" /> Executando validações V1–V9...
                                    </div>
                                )}
                                {tissErro && (
                                    <div className="text-xs text-red-400 flex items-center gap-2 py-1" role="alert">
                                        <AlertCircle size={13} /> {tissErro}
                                    </div>
                                )}
                                {tissResultado && !tissCarregando && (
                                    <>
                                        <div className={`text-xs font-medium mb-2 flex items-center gap-1.5 ${tissResultado.apto ? 'text-emerald-400' : 'text-amber-400'}`}>
                                            {tissResultado.apto ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
                                            {tissResultado.apto
                                                ? `Lote apto a gerar XML TISS (${tissResultado.resumo})`
                                                : `Pendências antes de gerar/enviar o XML (${tissResultado.resumo})`}
                                        </div>
                                        <ul className="space-y-1">
                                            {(tissResultado.validacoes || []).map(v => (
                                                <li key={v.codigo} className="flex items-start gap-2 text-xs">
                                                    <span className={v.ok ? 'text-emerald-400 shrink-0' : 'text-amber-400 shrink-0'}>
                                                        {v.ok ? <CheckCircle size={13} /> : <AlertTriangle size={13} />}
                                                    </span>
                                                    <span className="font-mono text-slate-500 shrink-0" title={`Validação ${v.codigo}`}>{v.codigo}</span>
                                                    <span className={v.ok ? 'text-slate-400' : 'text-slate-200'}>
                                                        {v.detalhe}
                                                        {v.quantidade != null && !v.ok && <span className="text-amber-300 font-semibold"> — corrigir antes do envio</span>}
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                        {tissResultado.config_tiss && (
                                            <p className="text-[10px] text-slate-500 mt-2">
                                                Versão vigente: TISS {tissResultado.config_tiss.versao_tiss}
                                                {tissResultado.config_tiss.versao_tuss ? ` · TUSS ${tissResultado.config_tiss.versao_tuss}` : ''}
                                                {tissResultado.config_tiss.politica_guia ? ` · política ${tissResultado.config_tiss.politica_guia}` : ''}
                                            </p>
                                        )}
                                    </>
                                )}
                                {xmlResultado && (
                                    <div className="mt-3 pt-3 border-t border-slate-800">
                                        <p className="text-xs font-medium text-violet-300 flex items-center gap-1.5 mb-1.5">
                                            <FileCode2 size={13} /> XML gerado — TISS {xmlResultado.versao_tiss} · {xmlResultado.total_guias} guias · {xmlResultado.total_itens} itens · R$ {(xmlResultado.valor_total ?? 0).toLocaleString('pt-BR')} · registro ANS {xmlResultado.registro_ans}
                                        </p>
                                        <ul className="space-y-1">
                                            {(xmlResultado.arquivos || []).map(a => (
                                                <li key={a.arquivo} className="text-xs text-slate-300 flex items-center gap-2 font-mono">
                                                    <span className={a.xsd_ok ? 'text-emerald-400' : 'text-red-400'} title={a.xsd_ok ? 'Válido contra o XSD oficial' : (a.xsd_erros || []).join(' | ')}>
                                                        {a.xsd_ok ? <CheckCircle size={12} /> : <XCircle size={12} />}
                                                    </span>
                                                    {a.arquivo}
                                                    <span className="text-slate-500">· {a.guias} guias · R$ {(a.valor ?? 0).toLocaleString('pt-BR')}</span>
                                                </li>
                                            ))}
                                        </ul>
                                        <p className="text-[10px] text-slate-500 mt-1.5">Arquivos gravados em <span className="font-mono">backend/exports/</span> (prontos para conferência; o envio ao portal continua pelo fluxo atual).</p>
                                    </div>
                                )}
                            </div>
                        )}
                        <div className="p-0 overflow-auto flex-1 flex flex-col">
                            {loadingItens ? (
                                <div className="flex justify-center items-center h-full text-slate-500">Carregando itens...</div>
                            ) : (
                                <>
                                    {/* Mini Dashboard */}
                                    <div className="bg-slate-800/80 p-4 border-b border-slate-700 grid grid-cols-6 gap-3 shrink-0">
                                        <div className="bg-slate-700/50 p-3 rounded-lg border border-slate-600/50 flex flex-col items-center justify-center">
                                            <span className="text-xs text-slate-400 uppercase font-semibold text-center leading-tight">Total Itens</span>
                                            <span className="text-2xl font-bold text-slate-100 mt-1">{totalItens}</span>
                                        </div>
                                        <div className="bg-emerald-500/10 p-3 rounded-lg border border-emerald-500/20 flex flex-col items-center justify-center">
                                            <span className="text-xs text-emerald-500/80 uppercase font-semibold text-center leading-tight">Conferido</span>
                                            <span className="text-2xl font-bold text-emerald-400 mt-1">{totalStatus67}</span>
                                        </div>
                                        <div className="bg-teal-500/10 p-3 rounded-lg border border-teal-500/20 flex flex-col items-center justify-center">
                                            <span className="text-xs text-teal-500/80 uppercase font-semibold text-center leading-tight">Valor Conf.</span>
                                            <span className="text-lg font-bold text-teal-400 mt-1" title={`R$ ${totalValorConferidos.toFixed(2)}`}>
                                                {totalValorConferidos > 1000 ? `R$ ${(totalValorConferidos/1000).toFixed(1)}k` : `R$ ${totalValorConferidos.toFixed(2)}`}
                                            </span>
                                        </div>
                                        <div className="bg-amber-500/10 p-3 rounded-lg border border-amber-500/20 flex flex-col items-center justify-center">
                                            <span className="text-xs text-amber-500/80 uppercase font-semibold text-center leading-tight">Não Conferido</span>
                                            <span className="text-2xl font-bold text-amber-400 mt-1">{totalStatus78}</span>
                                        </div>
                                        <div className="bg-orange-500/10 p-3 rounded-lg border border-orange-500/20 flex flex-col items-center justify-center">
                                            <span className="text-xs text-orange-500/80 uppercase font-semibold text-center leading-tight">Fora do Prazo</span>
                                            <span className="text-2xl font-bold text-orange-400 mt-1" title="Guias com prazo de faturamento expirado no portal — nenhuma ação é permitida">{totalForaPrazo}</span>
                                        </div>
                                        <div className="bg-red-500/10 p-3 rounded-lg border border-red-500/20 flex flex-col items-center justify-center">
                                            <span className="text-xs text-red-400 uppercase font-semibold text-center leading-tight">Removido</span>
                                            <span className="text-2xl font-bold text-red-400 mt-1">{totalStatus82}</span>
                                        </div>
                                        <div className="bg-indigo-500/10 p-3 rounded-lg border border-indigo-500/20 flex flex-col items-center justify-center">
                                            <span className="text-xs text-indigo-400 uppercase font-semibold text-center leading-tight">Conciliados</span>
                                            <span className="text-2xl font-bold text-indigo-400 mt-1">{totalConciliados}</span>
                                        </div>
                                    </div>

                                    {/* Filtros */}
                                    <div className="bg-slate-800 p-3 border-b border-slate-700 flex gap-3 shrink-0">
                                        <input 
                                            type="text" 
                                            placeholder="Filtrar por Detalhe ID" 
                                            className="bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 flex-1"
                                            value={filtroDetalhe}
                                            onChange={e => setFiltroDetalhe(e.target.value)}
                                        />
                                        <input 
                                            type="text" 
                                            placeholder="Filtrar por Guia" 
                                            className="bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 flex-1"
                                            value={filtroGuia}
                                            onChange={e => setFiltroGuia(e.target.value)}
                                        />
                                        <input 
                                            type="text" 
                                            placeholder="Filtrar por Beneficiário" 
                                            className="bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 flex-1"
                                            value={filtroBeneficiario}
                                            onChange={e => setFiltroBeneficiario(e.target.value)}
                                        />
                                        <select
                                            className="bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 flex-1"
                                            value={filtroStatusConf}
                                            onChange={e => setFiltroStatusConf(e.target.value)}
                                        >
                                            <option value="">Todos Status Conf.</option>
                                            <option value="67">Aceito / Conferido</option>
                                            <option value="78">Pendente / Não Conferido</option>
                                            <option value="82">Recusado / Removido</option>
                                            <option value="I">Inapto (sem data)</option>
                                            <option value="F">Fora do Prazo (expirado)</option>
                                        </select>
                                        <select
                                            className="bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 flex-1"
                                            value={filtroAnexo}
                                            onChange={e => setFiltroAnexo(e.target.value)}
                                        >
                                            <option value="">Todos (Anexo)</option>
                                            <option value="com">Com Anexo</option>
                                            <option value="sem">Sem Anexo</option>
                                        </select>
                                        <select
                                            className="bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 flex-1"
                                            value={filtroConciliacao}
                                            onChange={e => setFiltroConciliacao(e.target.value)}
                                        >
                                            <option value="">Conciliação: Todos</option>
                                            <option value="sim">Conciliados</option>
                                            <option value="nao">Não Conciliados</option>
                                        </select>
                                    </div>
                                    
                                    {/* Tabela */}
                                    <div className="overflow-auto flex-1 relative">
                                        <table className="w-full text-left text-sm text-slate-300">
                                            <thead className="text-xs uppercase bg-slate-800/80 text-slate-400 font-semibold sticky top-0 border-b border-slate-700 z-10 shadow-sm">
                                                <tr>
                                                    <th className="px-4 py-3">Detalhe ID</th>
                                                    <th className="px-4 py-3">{isAmilLote ? 'Pedido (Guia)' : 'Guia'}</th>
                                                    {isAmilLote && <th className="px-4 py-3">Guia Prestador</th>}
                                                    {isAmilLote && <th className="px-4 py-3">Senha</th>}
                                                    <th className="px-4 py-3">Beneficiário</th>
                                                    <th 
                                                        className="px-4 py-3 cursor-pointer hover:bg-slate-700/50 select-none transition-colors"
                                                        onClick={() => handleSort('nome')}
                                                    >
                                                        <div className="flex items-center gap-1">
                                                            <span>Nome</span>
                                                            <span className="text-[10px] text-slate-500">
                                                                {sortField === 'nome' ? (sortDirection === 'asc' ? ' ▲' : ' ▼') : ' ↕'}
                                                            </span>
                                                        </div>
                                                    </th>
                                                    <th 
                                                        className="px-4 py-3 cursor-pointer hover:bg-slate-700/50 select-none transition-colors"
                                                        onClick={() => handleSort('data')}
                                                    >
                                                        <div className="flex items-center gap-1">
                                                            <span>Data Realização</span>
                                                            <span className="text-[10px] text-slate-500">
                                                                {sortField === 'data' ? (sortDirection === 'asc' ? ' ▲' : ' ▼') : ' ↕'}
                                                            </span>
                                                        </div>
                                                    </th>
                                                    <th className="px-4 py-3">Valor</th>
                                                    {isAmilLote && <th className="px-4 py-3">Início</th>}
                                                    {isAmilLote && <th className="px-4 py-3">Fim</th>}
                                                    {isAmilLote && <th className="px-4 py-3">Profissional</th>}
                                                    {isAmilLote && <th className="px-4 py-3">Cód. Fat.</th>}
                                                    {isAmilLote && <th className="px-4 py-3">Situação Portal</th>}
                                                    <th 
                                                        className="px-4 py-3 cursor-pointer hover:bg-slate-700/50 select-none transition-colors"
                                                        onClick={() => handleSort('status_conf')}
                                                    >
                                                        <div className="flex items-center gap-1">
                                                            <span>Status Conf.</span>
                                                            <span className="text-[10px] text-slate-500">
                                                                {sortField === 'status_conf' ? (sortDirection === 'asc' ? ' ▲' : ' ▼') : ' ↕'}
                                                            </span>
                                                        </div>
                                                    </th>
                                                    <th 
                                                        className="px-4 py-3 cursor-pointer hover:bg-slate-700/50 select-none transition-colors"
                                                        onClick={() => handleSort('conciliacao')}
                                                    >
                                                        <div className="flex items-center gap-1">
                                                            <span>Conciliação</span>
                                                            <span className="text-[10px] text-slate-500">
                                                                {sortField === 'conciliacao' ? (sortDirection === 'asc' ? ' ▲' : ' ▼') : ' ↕'}
                                                            </span>
                                                        </div>
                                                    </th>
                                                    <th 
                                                        className="px-4 py-3 cursor-pointer hover:bg-slate-700/50 select-none transition-colors"
                                                        onClick={() => handleSort('anexo')}
                                                    >
                                                        <div className="flex items-center gap-1">
                                                            <span>Anexo</span>
                                                            <span className="text-[10px] text-slate-500">
                                                                {sortField === 'anexo' ? (sortDirection === 'asc' ? ' ▲' : ' ▼') : ' ↕'}
                                                            </span>
                                                        </div>
                                                    </th>
                                                    <th className="px-4 py-3 text-right">Ações</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-700/50">
                                                {sortedItens.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={isAmilLote ? "17" : "10"} className="px-4 py-8 text-center text-slate-500">
                                                            Nenhum item encontrado.
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    sortedItens.map((item, idx) => (
                                                        <tr key={idx} className="hover:bg-slate-800/30 transition-colors">
                                                            <td className="px-4 py-2 font-mono text-xs">{item.detalheId}</td>
                                                            <td className="px-4 py-2">{item.Guia}</td>
                                                            {isAmilLote && <td className="px-4 py-2 font-mono text-xs">{item.numero_guia_prestador || '-'}</td>}
                                                            {isAmilLote && <td className="px-4 py-2 font-mono text-xs">{item.senha || '-'}</td>}
                                                            <td className="px-4 py-2">{item.CodigoBeneficiario}</td>
                                                            <td className="px-4 py-2 text-xs">{item.nome_beneficiario || '-'}</td>
                                                            <td className="px-4 py-2">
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
                                                                        className="bg-slate-850 border border-slate-650 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 w-[130px]"
                                                                        autoFocus
                                                                    />
                                                                ) : (
                                                                    <div 
                                                                        onClick={() => {
                                                                            setEditingDateItemId(item.id);
                                                                            setEditingDateValue(item.dataRealizacao || '');
                                                                        }}
                                                                        className="cursor-pointer hover:bg-slate-800/80 p-1 rounded flex items-center justify-between gap-2 group min-h-[28px]"
                                                                        title="Clique para editar data"
                                                                    >
                                                                        <span>{formatDateDisplay(item.dataRealizacao)}</span>
                                                                        <Calendar size={12} className="opacity-0 group-hover:opacity-100 text-slate-400" />
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-2 font-mono text-xs text-slate-100">R$ {item.ValorProcedimento?.toFixed(2)}</td>
                                                            {isAmilLote && (
                                                                <td className="px-4 py-2">
                                                                    <input
                                                                        type="time"
                                                                        defaultValue={item.hora_inicio || ''}
                                                                        onBlur={(e) => {
                                                                            const v = e.target.value;
                                                                            if (v !== (item.hora_inicio || '')) {
                                                                                handleSaveAmilCampo(item, { hora_inicio: v }, { hora_inicio: v });
                                                                            }
                                                                        }}
                                                                        className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 w-[92px]"
                                                                    />
                                                                </td>
                                                            )}
                                                            {isAmilLote && (
                                                                <td className="px-4 py-2">
                                                                    <input
                                                                        type="time"
                                                                        defaultValue={item.hora_fim || ''}
                                                                        onBlur={(e) => {
                                                                            const v = e.target.value;
                                                                            if (v !== (item.hora_fim || '')) {
                                                                                handleSaveAmilCampo(item, { hora_fim: v }, { hora_fim: v });
                                                                            }
                                                                        }}
                                                                        className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 w-[92px]"
                                                                    />
                                                                </td>
                                                            )}
                                                            {isAmilLote && (
                                                                <td className="px-4 py-2">
                                                                    <select
                                                                        value={item.id_corpo_clinico || ''}
                                                                        onChange={(e) => {
                                                                            const idProf = e.target.value ? parseInt(e.target.value, 10) : 0;
                                                                            const profSel = profissionaisAmil.find(p => p.id === idProf);
                                                                            handleSaveAmilCampo(
                                                                                item,
                                                                                { id_corpo_clinico: idProf },
                                                                                { id_corpo_clinico: idProf || null, profissional_nome: profSel?.nome || null }
                                                                            );
                                                                        }}
                                                                        className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 max-w-[180px]"
                                                                    >
                                                                        <option value="">{item.profissional_nome || 'Selecione...'}</option>
                                                                        {profissionaisAmil.map(p => (
                                                                            <option key={p.id} value={p.id}>
                                                                                {p.nome}{p.codigo_amil ? ` (${p.codigo_amil})` : ''}
                                                                            </option>
                                                                        ))}
                                                                    </select>
                                                                </td>
                                                            )}
                                                            {isAmilLote && (
                                                                <td className="px-4 py-2">
                                                                    <input
                                                                        type="text"
                                                                        defaultValue={item.cod_procedimento_fat || ''}
                                                                        onBlur={(e) => {
                                                                            const v = e.target.value.trim();
                                                                            if (v !== (item.cod_procedimento_fat || '')) {
                                                                                handleSaveAmilCampo(item, { cod_procedimento_fat: v }, { cod_procedimento_fat: v });
                                                                            }
                                                                        }}
                                                                        placeholder="Cód. Fat."
                                                                        className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-200 w-[105px]"
                                                                    />
                                                                </td>
                                                            )}
                                                            {isAmilLote && (
                                                                <td className="px-4 py-2">
                                                                    <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                                                                        item.situacao_portal === 'DIGITADO'
                                                                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                                                            : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                                                    }`}>
                                                                        {item.situacao_portal === 'DIGITADO' ? 'Digitação Concluída' : 'Em digitação'}
                                                                    </span>
                                                                </td>
                                                            )}
                                                            <td className="px-4 py-2">
                                                                {item.status_conferencia === 'I' ? (
                                                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500" title="Item sem data de realização no portal — não habilitado a faturar">
                                                                        <XCircle size={14} className="text-slate-500" /> Inapto
                                                                    </span>
                                                                ) : item.status_conferencia === 'F' ? (
                                                                    <span
                                                                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-500"
                                                                        title={(item.portal_meta?.fora_prazo?.erro
                                                                            ? `Portal: ${item.portal_meta.fora_prazo.erro}`
                                                                            : 'Guia com prazo de faturamento expirado no portal — nenhuma ação é permitida')}
                                                                    >
                                                                        <Clock size={14} className="text-amber-500" /> Fora do Prazo
                                                                    </span>
                                                                ) : (
                                                                    <button onClick={() => handleStatusClick(item)} className="focus:outline-none transition-transform hover:scale-105 active:scale-95">
                                                                        {item.status_conferencia === 'A' || item.StatusConferencia == 67 ? (
                                                                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                                                                                <CheckCircle size={14} className="text-emerald-500" /> Aceito
                                                                            </span>
                                                                        ) : item.status_conferencia === 'R' || item.StatusConferencia == 82 ? (
                                                                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
                                                                                <XCircle size={14} className="text-red-500" /> Recusado
                                                                            </span>
                                                                        ) : (
                                                                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400">
                                                                                <HelpCircle size={16} className="text-blue-500" /> Pendente
                                                                            </span>
                                                                        )}
                                                                    </button>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-2">
                                                                <span className={`px-2 py-0.5 rounded text-xs font-medium ${item.StatusConciliacao?.toLowerCase() === 'conciliado' ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30' : 'bg-slate-700 text-slate-300'}`}>
                                                                    {item.StatusConciliacao}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-2">
                                                                {item.tem_anexo ? (
                                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" title="Guia possui anexo ativo no portal">
                                                                        <Paperclip size={12} /> Com Anexo
                                                                    </span>
                                                                ) : (
                                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-slate-800 text-slate-500 border border-slate-700" title="Guia sem anexo no portal">
                                                                        Sem Anexo
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-2 text-right">
                                                                <button
                                                                    onClick={() => handleSendOP7(item)}
                                                                    disabled={['I', 'F'].includes(item.status_conferencia)}
                                                                    className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-slate-800 rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                                                                    title={item.status_conferencia === 'I' ? 'Item Inapto — não enviável ao portal' : item.status_conferencia === 'F' ? 'Guia fora do prazo — o portal não permite mais nenhuma ação' : 'Enviar Job de Conferência OP18 (Portal)'}
                                                                >
                                                                    <Send size={14} />
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Anexos (OP19 — upload de PDF por guia com monitor e reprocessamento) */}
            {showAnexosModal && anexosLote && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
                        {/* Header */}
                        <div className="p-5 border-b border-slate-700 flex items-center justify-between bg-slate-850">
                            <div>
                                <h3 className="font-bold text-slate-100 flex items-center gap-2 text-base">
                                    <Paperclip size={18} className="text-amber-400" />
                                    Anexar Arquivos às Guias — Lote #{anexosLote.numero_lote || anexosLote.id_lote}
                                </h3>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    Protocolo: <span className="font-mono text-slate-200 font-semibold">{anexosLote.protocolo}</span> • Prestador: {anexosLote.cod_prestador}
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                {/* Tab selector */}
                                <div className="flex bg-slate-900 border border-slate-700 rounded-lg p-0.5 text-xs">
                                    <button
                                        onClick={() => setAnexosTab('monitor')}
                                        className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
                                            anexosTab === 'monitor'
                                                ? 'bg-primary text-white shadow-sm'
                                                : 'text-slate-400 hover:text-slate-200'
                                        }`}
                                    >
                                        <Activity size={13} />
                                        Monitor de Envios
                                        {anexosStatus?.total > 0 && (
                                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                                                anexosTab === 'monitor' ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
                                            }`}>
                                                {anexosStatus.total}
                                            </span>
                                        )}
                                    </button>
                                    <button
                                        onClick={() => setAnexosTab('novo')}
                                        className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 ${
                                            anexosTab === 'novo'
                                                ? 'bg-primary text-white shadow-sm'
                                                : 'text-slate-400 hover:text-slate-200'
                                        }`}
                                    >
                                        <Plus size={13} /> Nova Carga
                                    </button>
                                </div>
                                <button
                                    onClick={() => setShowAnexosModal(false)}
                                    className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded-lg transition-colors"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* Content Area */}
                        <div className="p-5 overflow-auto flex-1 space-y-4">
                            {anexosTab === 'monitor' ? (
                                <>
                                    {/* Dashboard Cards */}
                                    <div className="grid grid-cols-4 gap-3">
                                        <div className="bg-slate-900/70 border border-slate-700/60 rounded-xl p-3">
                                            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">Total Anexos</span>
                                            <span className="text-xl font-bold text-slate-100 mt-1 block">
                                                {anexosStatus?.total || 0}
                                            </span>
                                        </div>
                                        <div className="bg-emerald-950/30 border border-emerald-500/20 rounded-xl p-3">
                                            <span className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider block flex items-center gap-1">
                                                <CheckCircle size={12} /> Concluídos
                                            </span>
                                            <span className="text-xl font-bold text-emerald-300 mt-1 block">
                                                {anexosStatus?.concluidos || 0}
                                            </span>
                                        </div>
                                        <div className="bg-blue-950/30 border border-blue-500/20 rounded-xl p-3">
                                            <span className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider block flex items-center gap-1">
                                                {(anexosStatus?.processando || 0) > 0 ? <RefreshCw size={12} className="animate-spin text-blue-400" /> : <Clock size={12} />}
                                                Em Fila / Envio
                                            </span>
                                            <span className="text-xl font-bold text-blue-300 mt-1 block">
                                                {(anexosStatus?.pendentes || 0) + (anexosStatus?.processando || 0)}
                                            </span>
                                        </div>
                                        <div className="bg-red-950/30 border border-red-500/20 rounded-xl p-3">
                                            <span className="text-[11px] font-semibold text-red-400 uppercase tracking-wider block flex items-center gap-1">
                                                <AlertCircle size={12} /> Pend. Reprocessamento
                                            </span>
                                            {/* o Reprocessar reenvia todos os status=error; abortados é subconjunto de erros */}
                                            <span className="text-xl font-bold text-red-300 mt-1 block">
                                                {anexosStatus?.erros || 0}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Alert Banner se houver bloqueio ou anexos abortados */}
                                    {((anexosStatus?.abortados || 0) > 0 || (anexosStatus?.erros || 0) > 0 || anexosStatus?.bloqueio_detectado || anexosStatus?.sessao_rejeitada_detectada) && (
                                        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs text-amber-300">
                                            <div className="flex items-start gap-2.5">
                                                <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
                                                <div>
                                                    <div className="font-semibold text-amber-200">
                                                        {anexosStatus?.bloqueio_detectado
                                                            ? 'Bloqueio momentâneo do IPASGO detectado (403/429)!'
                                                            : anexosStatus?.sessao_rejeitada_detectada
                                                            ? 'Portal IPASGO rejeitando a sessão (401/500) — envio pausado.'
                                                            : 'Envio abortado após limite de 3 tentativas.'}
                                                    </div>
                                                    <div className="text-[11px] text-amber-300/80 mt-0.5">
                                                        {(anexosStatus?.abortados || anexosStatus?.erros)} anexo(s) pausados. O sistema <strong>reenvia automaticamente</strong> após uma breve espera; "Reprocessar" força o reenvio imediato.
                                                    </div>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => handleReprocessarAnexos()}
                                                disabled={reprocessandoAnexos}
                                                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 shadow-sm disabled:opacity-50"
                                            >
                                                <RefreshCw size={13} className={reprocessandoAnexos ? "animate-spin" : ""} />
                                                Reprocessar Pendentes
                                            </button>
                                        </div>
                                    )}

                                    {/* Actions Row */}
                                    <div className="flex items-center justify-between pt-1">
                                        <div className="text-xs font-semibold text-slate-300 flex items-center gap-2">
                                            <span>Arquivos do Lote ({anexosStatus?.itens?.length || 0})</span>
                                            {loadingAnexosStatus && (
                                                <span className="text-[10px] text-slate-500 flex items-center gap-1 font-normal">
                                                    <RefreshCw size={10} className="animate-spin" /> Atualizando...
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {((anexosStatus?.pendentes || 0) > 0 || (anexosStatus?.processando || 0) > 0) && (
                                                <button
                                                    onClick={handleAbortarAnexos}
                                                    disabled={abortandoAnexos}
                                                    className="px-3 py-1.5 bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50"
                                                    title="Interrompe o envio dos jobs em fila para não insistir contra o portal bloqueado"
                                                >
                                                    <XCircle size={14} className="text-red-400" />
                                                    {abortandoAnexos ? 'Abortando…' : 'Abortar Fila'}
                                                </button>
                                            )}
                                            {((anexosStatus?.abortados || 0) > 0 || (anexosStatus?.erros || 0) > 0) && (
                                                <button
                                                    onClick={() => handleReprocessarAnexos()}
                                                    disabled={reprocessandoAnexos}
                                                    className="px-3 py-1.5 bg-primary hover:bg-primary-dark text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 disabled:opacity-50 shadow-sm"
                                                    title="Reenviar todos os anexos que falharam ou foram abortados"
                                                >
                                                    <RefreshCw size={13} className={reprocessandoAnexos ? "animate-spin" : ""} />
                                                    {reprocessandoAnexos ? 'Reenviando…' : 'Reprocessar Todos'}
                                                </button>
                                            )}
                                            <button
                                                onClick={() => carregarStatusAnexos(anexosLote.id_lote)}
                                                className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-700/60 rounded-lg transition-colors"
                                                title="Atualizar lista agora"
                                            >
                                                <RefreshCw size={14} className={loadingAnexosStatus ? "animate-spin" : ""} />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Table of Jobs */}
                                    <div className="border border-slate-700 rounded-xl overflow-hidden bg-slate-900/40">
                                        {(!anexosStatus?.itens || anexosStatus.itens.length === 0) ? (
                                            <div className="p-8 text-center text-slate-500 text-xs">
                                                Nenhum anexo foi enviado ainda para este lote.
                                                <div className="mt-2">
                                                    <button
                                                        onClick={() => setAnexosTab('novo')}
                                                        className="text-primary hover:underline font-semibold"
                                                    >
                                                        Carregar pasta com PDFs agora →
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <table className="w-full text-xs">
                                                <thead className="bg-slate-900/90 text-slate-400 uppercase text-[11px] font-semibold border-b border-slate-700/70">
                                                    <tr>
                                                        <th className="px-3.5 py-2.5 text-left">Arquivo</th>
                                                        <th className="px-3.5 py-2.5 text-left">Guia</th>
                                                        <th className="px-3.5 py-2.5 text-left">Senha</th>
                                                        <th className="px-3.5 py-2.5 text-center">Tentativas</th>
                                                        <th className="px-3.5 py-2.5 text-left">Status</th>
                                                        <th className="px-3.5 py-2.5 text-left">Detalhe / Erro</th>
                                                        <th className="px-3.5 py-2.5 text-right">Ação</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-800">
                                                    {anexosStatus.itens.map((item) => (
                                                        <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                                                            <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-200 break-all max-w-[200px]" title={item.caminho}>
                                                                {item.arquivo}
                                                            </td>
                                                            <td className="px-3.5 py-2.5 font-mono text-slate-300">{item.guia || '—'}</td>
                                                            <td className="px-3.5 py-2.5 font-mono text-slate-400">{item.senha || '—'}</td>
                                                            <td className="px-3.5 py-2.5 text-center font-mono">
                                                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                                    item.attempts >= item.max_attempts
                                                                        ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                                                                        : item.attempts > 0
                                                                        ? 'bg-amber-500/20 text-amber-300'
                                                                        : 'text-slate-500'
                                                                }`}>
                                                                    {item.attempts}/{item.max_attempts}
                                                                </span>
                                                            </td>
                                                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                                                                {item.status === 'success' ? (
                                                                    <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold text-[11px]">
                                                                        <CheckCircle size={12} /> Concluído
                                                                    </span>
                                                                ) : item.status === 'processing' || item.status === 'running' ? (
                                                                    <span className="inline-flex items-center gap-1 text-blue-400 font-semibold text-[11px]">
                                                                        <RefreshCw size={12} className="animate-spin text-blue-400" /> Enviando…
                                                                    </span>
                                                                ) : item.status === 'pending' ? (
                                                                    <span className="inline-flex items-center gap-1 text-amber-400 font-medium text-[11px]">
                                                                        <Clock size={12} /> Na Fila
                                                                    </span>
                                                                ) : item.is_abortado ? (
                                                                    <span className="inline-flex items-center gap-1 text-red-400 font-semibold text-[11px]" title={item.error_message}>
                                                                        <AlertCircle size={12} /> Abortado (Pendente)
                                                                    </span>
                                                                ) : (
                                                                    <span className="inline-flex items-center gap-1 text-red-400 font-medium text-[11px]" title={item.error_message}>
                                                                        <XCircle size={12} /> Falhou
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-3.5 py-2.5 text-[11px] text-slate-400 max-w-[240px] truncate" title={item.error_message || ''}>
                                                                {item.status === 'success' ? (
                                                                    <span className="text-emerald-500/80">Enviado ao portal</span>
                                                                ) : item.error_message && item.error_message.startsWith('[auto-retry') ? (
                                                                    <span className="text-blue-400/80">Reenvio automático agendado</span>
                                                                ) : item.error_message ? (
                                                                    <span className="text-red-400/90">{item.error_message}</span>
                                                                ) : (
                                                                    <span className="text-slate-500 italic">Aguardando worker</span>
                                                                )}
                                                            </td>
                                                            <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                                                                {item.status !== 'success' && (
                                                                    <button
                                                                        onClick={() => handleReprocessarAnexos([item.id])}
                                                                        disabled={reprocessandoAnexos}
                                                                        className="p-1 px-2 text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded text-[11px] transition-colors inline-flex items-center gap-1"
                                                                        title="Reprocessar este anexo"
                                                                    >
                                                                        <RefreshCw size={11} className={reprocessandoAnexos ? "animate-spin" : ""} />
                                                                        Reprocessar
                                                                    </button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        )}
                                    </div>
                                </>
                            ) : (
                                /* Nova Carga de Anexos */
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-400 uppercase mb-1">
                                            Pasta com os PDFs
                                        </label>
                                        <textarea
                                            rows={3}
                                            placeholder={'G:\\Meu Drive\\IPASGO-FATURAMENTO\\IPASGO-OUTUBRO\\IPASGO-10-OUTPUT\\teste'}
                                            value={anexosTexto}
                                            onChange={e => { setAnexosTexto(e.target.value); setAnexosPreview(null); setAnexosResultado(null); }}
                                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 font-mono focus:outline-none focus:border-primary resize-y"
                                        />
                                        <p className="text-[11px] text-slate-500 mt-1">
                                            Informe a pasta (ou cole os caminhos, um por linha): todos os PDFs dela são analisados — se a pasta só tiver subpastas, elas são usadas automaticamente (até 3 níveis). A senha (11 dígitos) é lida do fim do nome do arquivo e a guia são os 8 primeiros dígitos. 1 job por PDF válido.
                                        </p>
                                    </div>

                                    <div className="flex gap-2">
                                        <button
                                            onClick={handleAnalisarAnexos}
                                            disabled={analisandoAnexos || criandoAnexos}
                                            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                                        >
                                            {analisandoAnexos ? 'Analisando…' : 'Analisar'}
                                        </button>
                                        {anexosPreview && (
                                            <button
                                                onClick={handleCriarAnexos}
                                                disabled={criandoAnexos || anexosPreview.validos === 0}
                                                className="px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 flex items-center gap-2"
                                            >
                                                <FileUp size={14} />
                                                {criandoAnexos ? 'Criando…' : `Criar ${anexosPreview.validos} job(s) (OP19)`}
                                            </button>
                                        )}
                                    </div>

                                    {anexosPreview && (
                                        <div className="border border-slate-700 rounded-lg overflow-hidden">
                                            <table className="w-full text-xs">
                                                <thead className="bg-slate-900/80 text-slate-400 uppercase">
                                                    <tr>
                                                        <th className="px-3 py-2 text-left">Arquivo</th>
                                                        <th className="px-3 py-2 text-left">Senha</th>
                                                        <th className="px-3 py-2 text-left">Guia</th>
                                                        <th className="px-3 py-2 text-left">Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-700/50">
                                                    {(anexosPreview.data || []).map((d, i) => (
                                                        <tr key={i} className="text-slate-300">
                                                            <td className="px-3 py-2 font-mono text-[11px] break-all" title={d.caminho}>{d.arquivo}</td>
                                                            <td className="px-3 py-2 font-mono">{d.senha || '—'}</td>
                                                            <td className="px-3 py-2 font-mono">{d.guia || '—'}</td>
                                                            <td className="px-3 py-2">
                                                                {d.valido
                                                                    ? <span className="text-emerald-400 font-semibold">Válido</span>
                                                                    : <span className="text-red-400" title={d.motivo}>{d.motivo}</span>}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                            <div className="px-3 py-2 bg-slate-900/60 text-[11px] text-slate-400">
                                                {(() => {
                                                    const dup = (anexosPreview.expansao || []).reduce((s, e) => s + (e.duplicados || 0), 0);
                                                    const subnivel = (anexosPreview.expansao || []).some(e => e.subnivel);
                                                    return (
                                                        <>
                                                            {anexosPreview.validos} válido(s) de {(anexosPreview.data || []).length} PDF(s)
                                                            {subnivel ? ' • PDFs encontrados em subpasta(s) da pasta informada' : ''}
                                                            {dup > 0 ? ` • ${dup} cópia(s) duplicada(s) (mesma senha) ignorada(s)` : ''}
                                                            {anexosPreview.ignorados_nao_pdf > 0 ? ` • ${anexosPreview.ignorados_nao_pdf} item(ns) não-PDF/subpasta ignorado(s)` : ''}
                                                        </>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    )}

                                    {anexosResultado && (
                                        <div className={`text-sm rounded-lg px-4 py-3 border ${anexosResultado.rejeitados?.length ? 'bg-amber-500/10 border-amber-500/20 text-amber-300' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'}`}>
                                            <div className="font-semibold">
                                                {anexosResultado.criados} job(s) de anexo criados (OP19).
                                            </div>
                                            {anexosResultado.rejeitados?.length > 0 && (
                                                <ul className="mt-1 list-disc list-inside text-xs">
                                                    {anexosResultado.rejeitados.map((r, i) => (
                                                        <li key={i}>{r.arquivo}: {r.motivo}</li>
                                                    ))}
                                                </ul>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
