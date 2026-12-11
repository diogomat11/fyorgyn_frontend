import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
    Plus, X, Send, Loader2, CheckCircle2, AlertTriangle,
    ArrowLeftRight, FileText, Link as LinkIcon, Upload, Download, Eye, ExternalLink
} from 'lucide-react';
import Button from './ui/Button';
import api from '../services/api';

export const TIPOS_ANEXO_IPASGO = [
    { id: 1, label: 'PEDIDO MEDICO' },
    { id: 33, label: 'RELATÓRIO CLÍNICO' },
    { id: 72, label: 'JUSTIFICATIVA CLINICA' },
];

const inferTipoIdFromDesc = (desc) => {
    const up = String(desc || '').toUpperCase();
    if (up.includes('RELAT')) return 33;
    if (up.includes('JUSTIF')) return 72;
    return 1;
};

const montarUrlStorageView = (anx, download = false) => {
    if (!anx?.storage_key) return '';
    const apiBase = import.meta.env.VITE_API_URL || '/api';
    const cleanApiBase = apiBase.endsWith('/') ? apiBase.slice(0, -1) : apiBase;
    const token = localStorage.getItem('token') || '';
    const dlParam = download ? '&download=true' : '';
    return `${cleanApiBase}/guias/anexos/view?storage_key=${encodeURIComponent(anx.storage_key)}&nome=${encodeURIComponent(anx.nome || '')}${dlParam}&token=${encodeURIComponent(token)}`;
};

const getBackendBaseUrl = () => {
    let base = import.meta.env.VITE_API_URL || '';
    if (base.endsWith('/api')) base = base.slice(0, -4);
    else if (base.endsWith('/api/')) base = base.slice(0, -5);
    return base || 'http://127.0.0.1:8000';
};

export default function SolicitacaoAnexosPanel({ solicitacao, podeEditar, onJobCreated, onClose }) {
    const anexos = Array.isArray(solicitacao.anexos_guia) ? solicitacao.anexos_guia : [];

    const [showForm, setShowForm] = useState(false);
    const [arquivoAntigo, setArquivoAntigo] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [codTipoAnexo, setCodTipoAnexo] = useState(1);
    const [useLink, setUseLink] = useState(false);
    const [file, setFile] = useState(null);
    const [linkUrl, setLinkUrl] = useState('');
    const [prontuarioDocs, setProntuarioDocs] = useState([]);
    const [enviando, setEnviando] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const [previewAnexo, setPreviewAnexo] = useState(null);

    // Busca documentos do prontuário quando o usuário ativa o modo Link/Prontuário
    useEffect(() => {
        if (!useLink || !solicitacao.carteirinha_id) return;
        const patientId = solicitacao.carteirinha_id;
        const patientName = solicitacao.nome_paciente ? encodeURIComponent(solicitacao.nome_paciente) : '';

        Promise.allSettled([
            api.get(`/relatorios/?id_paciente=${patientId}`),
            api.get(`/guias/relatorios?id_paciente=${patientId}&tipo_relatorio=PTS&nome_paciente=${patientName}`),
            api.get(`/guias/relatorios?id_paciente=${patientId}&tipo_relatorio=ANEXO-II&nome_paciente=${patientName}`),
        ]).then(([rmRes, ptsRes, aiRes]) => {
            const docs = [];
            if (rmRes.status === 'fulfilled') {
                const list = rmRes.value.data?.data || rmRes.value.data || [];
                list.forEach((r) => {
                    if (r.url_arquivo) {
                        const dt = r.data_relatorio ? r.data_relatorio.split('-').reverse().join('/') : 'N/D';
                        docs.push({ id: `rm-${r.id}`, url: r.url_arquivo, label: `Pedido Médico - ${dt}` });
                    }
                });
            }
            if (ptsRes.status === 'fulfilled' && Array.isArray(ptsRes.value.data)) {
                ptsRes.value.data.forEach((r) => {
                    if (r.url_arquivo) {
                        docs.push({ id: `pts-${r.id}`, url: r.url_arquivo, label: `${r.nome_profissional || 'Profissional'} - Relatório Clínico (PTS)` });
                    }
                });
            }
            if (aiRes.status === 'fulfilled' && Array.isArray(aiRes.value.data)) {
                aiRes.value.data.forEach((r) => {
                    if (r.url_arquivo) {
                        docs.push({ id: `ai-${r.id}`, url: r.url_arquivo, label: `${r.nome_profissional || 'Profissional'} - Justificativa / ANEXO-II` });
                    }
                });
            }
            setProntuarioDocs(docs);
        });
    }, [useLink, solicitacao.carteirinha_id, solicitacao.nome_paciente]);

    const resetForm = () => {
        setShowForm(false);
        setArquivoAntigo(null);
        setCodTipoAnexo(1);
        setUseLink(false);
        setFile(null);
        setLinkUrl('');
    };

    const abrirAdicionar = () => {
        setFeedback(null);
        setConfirmDelete(null);
        setArquivoAntigo(null);
        setCodTipoAnexo(1);
        setFile(null);
        setLinkUrl('');
        setShowForm(true);
    };

    const abrirTrocar = (anx) => {
        setFeedback(null);
        setConfirmDelete(null);
        setArquivoAntigo(anx.nome);
        setCodTipoAnexo(anx.id_tipo_anexo || inferTipoIdFromDesc(anx.desc_tipo_anexo));
        setFile(null);
        setLinkUrl('');
        setShowForm(true);
    };

    const criarJobAnexo = async (paramsObj) => {
        await api.post('/jobs/', {
            type: 'single',
            carteirinha_ids: null,
            id_convenio: solicitacao.id_convenio,
            rotina: 'op22_gerenciar_anexo_guia',
            params: JSON.stringify(paramsObj),
        });
        if (onJobCreated) onJobCreated();
    };

    const handleSincronizarGuia = async () => {
        setEnviando(true);
        setFeedback(null);
        try {
            await api.post('/jobs/', {
                type: 'single',
                carteirinha_ids: null,
                id_convenio: solicitacao.id_convenio,
                rotina: '11',
                params: JSON.stringify({ guia: solicitacao.guia }),
            });
            if (onJobCreated) onJobCreated();
            setFeedback({ tipo: 'ok', msg: 'Sincronização da guia enfileirada! Em instantes o anexo estará disponível.' });
            setPreviewAnexo(null);
        } catch (e) {
            const detail = e?.response?.data?.detail || 'Falha ao enfileirar sincronização da guia.';
            setFeedback({ tipo: 'erro', msg: detail });
        } finally {
            setEnviando(false);
        }
    };

    const handleExcluir = async (nomeArquivo) => {
        setEnviando(true);
        setFeedback(null);
        try {
            await criarJobAnexo({
                acao: 'excluir',
                guia: solicitacao.guia,
                guia_prestador: solicitacao.guia_prestador || '',
                nome_arquivo: nomeArquivo,
            });
            setConfirmDelete(null);
            setFeedback({ tipo: 'ok', msg: 'Exclusão enfileirada! A lista será atualizada em instantes.' });
        } catch (e) {
            const detail = e?.response?.data?.detail || 'Falha ao enfileirar exclusão.';
            setFeedback({ tipo: 'erro', msg: detail });
        } finally {
            setEnviando(false);
        }
    };

    const handleEnviar = async () => {
        if (!useLink && !file) return;
        if (useLink && !linkUrl.trim()) return;

        setEnviando(true);
        setFeedback(null);
        try {
            let caminhoArquivo = linkUrl.trim();
            let nomeArquivo = '';

            if (!useLink && file) {
                const formDataUpload = new FormData();
                formDataUpload.append('file', file);
                const res = await api.post('/jobs/upload-anexo', formDataUpload, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                const url = res.data?.url || '';
                caminhoArquivo = url.startsWith('/uploads') ? `${getBackendBaseUrl()}${url}` : url;
                nomeArquivo = file.name;
            } else {
                nomeArquivo = caminhoArquivo.split('/').pop()?.split('?')[0] || 'anexo.pdf';
            }

            const paramsObj = {
                acao: arquivoAntigo ? 'trocar' : 'anexar',
                guia: solicitacao.guia,
                guia_prestador: solicitacao.guia_prestador || '',
                cod_tipo_anexo: Number(codTipoAnexo),
                caminho_arquivo: caminhoArquivo,
                nome_arquivo: nomeArquivo,
                ...(arquivoAntigo ? { arquivo_antigo: arquivoAntigo } : {}),
            };

            await criarJobAnexo(paramsObj);
            resetForm();
            setFeedback({
                tipo: 'ok',
                msg: arquivoAntigo
                    ? 'Troca de anexo enfileirada! A guia será atualizada em instantes.'
                    : 'Envio de anexo enfileirado! A guia será atualizada em instantes.',
            });
        } catch (e) {
            const detail = e?.response?.data?.detail || 'Falha ao enviar anexo.';
            setFeedback({ tipo: 'erro', msg: detail });
        } finally {
            setEnviando(false);
        }
    };

    return (
        <div className="p-4 max-h-[420px] overflow-y-auto custom-scrollbar bg-slate-950/50 space-y-3">
            {podeEditar && !showForm && (
                <button
                    type="button"
                    onClick={abrirAdicionar}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-dashed border-blue-500/40 bg-blue-500/5 text-xs font-medium text-blue-300 hover:bg-blue-500/15 transition-colors"
                >
                    <Plus size={14} /> Incluir Anexo
                </button>
            )}

            {podeEditar && showForm && (
                <div className="p-3 bg-slate-900/90 rounded-lg border border-blue-500/40 space-y-2.5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-text-primary truncate max-w-[290px]">
                            {arquivoAntigo ? `Trocar: ${arquivoAntigo}` : 'Incluir Novo Anexo'}
                        </span>
                        <button
                            type="button"
                            onClick={resetForm}
                            className="text-text-secondary hover:text-text-primary p-0.5"
                            disabled={enviando}
                        >
                            <X size={14} />
                        </button>
                    </div>

                    <div>
                        <label className="block text-[10px] text-text-secondary mb-1">Tipo de Arquivo</label>
                        <select
                            value={codTipoAnexo}
                            onChange={(e) => setCodTipoAnexo(Number(e.target.value))}
                            className="w-full bg-slate-950 border border-border/60 text-text-primary text-xs px-2.5 py-1.5 rounded focus:border-blue-500 outline-none"
                        >
                            {TIPOS_ANEXO_IPASGO.map((t) => (
                                <option key={t.id} value={t.id}>{t.label}</option>
                            ))}
                        </select>
                    </div>

                    <div className="flex items-center gap-3 text-[11px]">
                        <button
                            type="button"
                            onClick={() => { setUseLink(false); setLinkUrl(''); }}
                            className={`flex items-center gap-1 px-2 py-1 rounded ${!useLink ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40' : 'text-text-secondary hover:text-text-primary'}`}
                        >
                            <Upload size={12} /> Arquivo
                        </button>
                        <button
                            type="button"
                            onClick={() => { setUseLink(true); setFile(null); }}
                            className={`flex items-center gap-1 px-2 py-1 rounded ${useLink ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40' : 'text-text-secondary hover:text-text-primary'}`}
                        >
                            <LinkIcon size={12} /> Link / Prontuário
                        </button>
                    </div>

                    {!useLink ? (
                        <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                            onChange={(e) => setFile(e.target.files?.[0] || null)}
                            className="w-full text-[11px] text-text-secondary file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-[11px] file:font-medium file:bg-blue-500/20 file:text-blue-300 hover:file:bg-blue-500/30 file:cursor-pointer"
                        />
                    ) : (
                        <div className="space-y-2">
                            {prontuarioDocs.length > 0 && (
                                <select
                                    value={linkUrl}
                                    onChange={(e) => setLinkUrl(e.target.value)}
                                    className="w-full bg-slate-950 border border-border/60 text-text-primary text-xs px-2.5 py-1.5 rounded focus:border-blue-500 outline-none"
                                >
                                    <option value="">Selecionar documento do prontuário...</option>
                                    {prontuarioDocs.map((doc) => (
                                        <option key={doc.id} value={doc.url}>{doc.label}</option>
                                    ))}
                                </select>
                            )}
                            <input
                                type="url"
                                value={linkUrl}
                                onChange={(e) => setLinkUrl(e.target.value)}
                                placeholder="https://... (link do arquivo PDF)"
                                className="w-full bg-slate-950 border border-border/60 text-text-primary text-xs px-2.5 py-1.5 rounded focus:border-blue-500 outline-none"
                            />
                        </div>
                    )}

                    <div className="flex justify-end gap-2 pt-1">
                        <button
                            type="button"
                            onClick={resetForm}
                            className="text-xs text-text-secondary hover:text-text-primary px-2.5 py-1"
                            disabled={enviando}
                        >
                            Cancelar
                        </button>
                        <Button
                            size="sm"
                            onClick={handleEnviar}
                            disabled={enviando || (!useLink ? !file : !linkUrl.trim())}
                            className="bg-blue-600 hover:bg-blue-500 h-7 px-3 text-xs"
                        >
                            {enviando
                                ? <><Loader2 size={12} className="mr-1 animate-spin" /> Enviando</>
                                : <><Send size={12} className="mr-1" /> {arquivoAntigo ? 'Trocar' : 'Enviar'}</>}
                        </Button>
                    </div>
                </div>
            )}

            {anexos.length === 0 ? (
                <div className="text-center py-5 border border-dashed border-border rounded-lg text-text-secondary">
                    <p className="text-xs">Nenhum anexo importado para esta guia.</p>
                    <p className="text-[10px] mt-1">
                        {podeEditar
                            ? 'Use o botão "Incluir Anexo" acima para enviar um arquivo ou atualize a guia para importar do portal.'
                            : 'Atualize a guia para importar os anexos do portal.'}
                    </p>
                </div>
            ) : (
                <div className="space-y-2">
                    {anexos.map((anx, idx) => (
                        <div key={`${anx.nome}-${idx}`} className="p-2.5 bg-slate-800/40 rounded border border-border/30 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                    {anx.desc_tipo_anexo && (
                                        <span className="inline-block text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 mb-1">
                                            {anx.desc_tipo_anexo}
                                        </span>
                                    )}
                                    <div className="flex items-center gap-1.5">
                                        <FileText size={12} className="text-text-secondary shrink-0" />
                                        {anx.storage_key ? (
                                            <button
                                                type="button"
                                                onClick={() => setPreviewAnexo(anx)}
                                                className="text-[11px] text-blue-300 hover:text-blue-200 hover:underline truncate text-left"
                                                title={`Visualizar: ${anx.nome}`}
                                            >
                                                {anx.nome}
                                            </button>
                                        ) : (
                                            <p className="text-[11px] text-text-primary truncate" title={anx.nome}>
                                                {anx.nome}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setPreviewAnexo(anx)}
                                        className="p-1 text-text-secondary hover:text-indigo-400 transition-colors"
                                        title="Visualizar anexo"
                                    >
                                        <Eye size={14} />
                                    </button>
                                    {anx.storage_key && (
                                        <a
                                            href={montarUrlStorageView(anx, true)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="p-1 text-text-secondary hover:text-emerald-400 transition-colors"
                                            title="Baixar anexo"
                                        >
                                            <Download size={13} />
                                        </a>
                                    )}
                                    {podeEditar && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => abrirTrocar(anx)}
                                                disabled={enviando}
                                                className="p-1 text-text-secondary hover:text-blue-400 transition-colors disabled:opacity-50"
                                                title="Trocar anexo"
                                            >
                                                <ArrowLeftRight size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfirmDelete(confirmDelete === anx.nome ? null : anx.nome)}
                                                disabled={enviando}
                                                className="p-1 text-text-secondary hover:text-rose-400 transition-colors disabled:opacity-50"
                                                title="Excluir anexo"
                                            >
                                                <X size={14} />
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                            {confirmDelete === anx.nome && (
                                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/30 text-[10px]">
                                    <span className="text-rose-300">Excluir este anexo no portal?</span>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setConfirmDelete(null)}
                                            className="px-2 py-0.5 text-text-secondary hover:text-text-primary"
                                            disabled={enviando}
                                        >
                                            Não
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleExcluir(anx.nome)}
                                            className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium"
                                            disabled={enviando}
                                        >
                                            {enviando ? 'Excluindo...' : 'Sim, excluir'}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {feedback && (
                <div className={`flex items-start gap-1.5 text-[11px] ${feedback.tipo === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {feedback.tipo === 'ok'
                        ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                        : <AlertTriangle size={14} className="mt-0.5 shrink-0" />}
                    <span>{feedback.msg}</span>
                </div>
            )}

            {!podeEditar && (
                <div className="flex justify-end pt-1">
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-xs text-text-secondary hover:text-text-primary px-2.5 py-1"
                    >
                        Fechar
                    </button>
                </div>
            )}

            {previewAnexo && createPortal(
                <div
                    className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6"
                    onClick={(e) => {
                        e.stopPropagation();
                        if (e.target === e.currentTarget) setPreviewAnexo(null);
                    }}
                >
                    <div
                        className="bg-slate-900 border border-slate-700 w-full max-w-[820px] h-[90vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800 bg-slate-950/70 shrink-0 gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <FileText size={18} className="text-indigo-400 shrink-0" />
                                <div className="min-w-0">
                                    <h3 className="text-sm font-bold text-slate-100 truncate" title={previewAnexo.nome}>
                                        {previewAnexo.nome}
                                    </h3>
                                    {previewAnexo.desc_tipo_anexo && (
                                        <span className="inline-block text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 mt-0.5">
                                            {previewAnexo.desc_tipo_anexo}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {previewAnexo.storage_key && (
                                    <a
                                        href={montarUrlStorageView(previewAnexo, false)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
                                        title="Abrir em nova aba"
                                    >
                                        <ExternalLink size={13} /> Abrir em nova aba
                                    </a>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setPreviewAnexo(null)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
                                    title="Fechar"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 bg-slate-950 flex items-center justify-center overflow-hidden">
                            {!previewAnexo.storage_key ? (
                                <div className="text-center p-6 max-w-md space-y-3">
                                    <AlertTriangle size={28} className="text-amber-400 mx-auto" />
                                    <p className="text-sm font-medium text-slate-200">
                                        Anexo ainda não sincronizado no storage.
                                    </p>
                                    <p className="text-xs text-slate-400">
                                        Clique abaixo para baixar os anexos desta guia do portal IPASGO via worker (OP11) e armazená-los com segurança para visualização.
                                    </p>
                                    <Button
                                        size="sm"
                                        onClick={handleSincronizarGuia}
                                        disabled={enviando}
                                        className="bg-blue-600 hover:bg-blue-500"
                                    >
                                        {enviando ? 'Enfileirando...' : 'Sincronizar Anexo da Guia'}
                                    </Button>
                                </div>
                            ) : /\.(jpe?g|png|gif|webp)(\?|$)/i.test(previewAnexo.nome || '') ? (
                                <img
                                    src={montarUrlStorageView(previewAnexo, false)}
                                    alt={previewAnexo.nome}
                                    className="max-w-full max-h-full object-contain"
                                />
                            ) : (
                                <iframe
                                    src={montarUrlStorageView(previewAnexo, false)}
                                    title={previewAnexo.nome}
                                    className="w-full h-full border-0 bg-white"
                                />
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
