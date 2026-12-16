import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
    ShieldCheck,
    FileCode2,
    Loader2,
    X,
    CheckCircle,
    AlertTriangle,
    AlertCircle,
    XCircle,
    Paperclip,
    RefreshCw,
} from 'lucide-react';
import tissApi from '../services/tiss';

/**
 * Painel reutilizável de Checklist Pré-Lote TISS (V1–V9 + pendências de anexo)
 * e geração de XML TISS por versão parametrizada em `config_tiss_convenio`.
 */
export default function TissChecklistPanel({
    numeroLote,
    idConvenio,
    isOpen,
    onClose,
    onFiltrarSemAnexo = null,
    autoRunKey = 0,
}) {
    const [carregando, setCarregando] = useState(false);
    const [resultado, setResultado] = useState(null);
    const [erro, setErro] = useState('');
    const [cnesOverride, setCnesOverride] = useState('');
    const [xmlCarregando, setXmlCarregando] = useState(false);
    const [xmlResultado, setXmlResultado] = useState(null);

    const executarChecklist = async (cnesCustom = cnesOverride) => {
        if (!numeroLote || !idConvenio) return;
        setCarregando(true);
        setErro('');
        try {
            const cnesClean = (cnesCustom || '').trim() || null;
            const res = await tissApi.validarLote(numeroLote, Number(idConvenio), cnesClean);
            setResultado(res);
        } catch (e) {
            setErro(e.response?.data?.detail || e.message || 'Erro ao executar o checklist TISS do lote.');
        } finally {
            setCarregando(false);
        }
    };

    const executarGeracaoXml = async (forcar = false) => {
        if (!numeroLote || !idConvenio) return;
        setXmlCarregando(true);
        setErro('');
        try {
            const cnesClean = (cnesOverride || '').trim() || null;
            const res = await tissApi.gerarXmlLote(numeroLote, Number(idConvenio), cnesClean, forcar);
            if (res?.arquivos?.length) {
                setXmlResultado(res);
                if (res.validacoes) {
                    setResultado(prev => prev || res);
                }
            } else if (res && res.apto === false) {
                setResultado(res);
                const reprovadas = (res.validacoes || [])
                    .filter(v => !v.ok)
                    .map(v => `• ${v.codigo}: ${v.detalhe}`)
                    .join('\n');
                if (
                    window.confirm(
                        `O checklist TISS identificou pendências neste lote:\n\n${reprovadas}\n\nDeseja gerar o XML mesmo assim para conferência/diagnóstico?`
                    )
                ) {
                    await executarGeracaoXml(true);
                }
            }
        } catch (e) {
            setErro(e.response?.data?.detail || e.message || 'Erro ao gerar o XML TISS do lote.');
        } finally {
            setXmlCarregando(false);
        }
    };

    useEffect(() => {
        if (isOpen && numeroLote && idConvenio) {
            setXmlResultado(null);
            executarChecklist();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, numeroLote, idConvenio, autoRunKey]);

    if (!isOpen) return null;

    const pendAnexo = resultado?.pendencias_anexo;

    return (
        <div className="bg-slate-950/85 border-b border-slate-800 px-4 py-3.5 shrink-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <ShieldCheck size={15} className="text-sky-400" />
                    <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                        Checklist Pré-Lote TISS — Lote nº {numeroLote || '—'}
                    </span>
                    {resultado?.config_tiss && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-sky-500/15 text-sky-300 border border-sky-500/30">
                            TISS {resultado.config_tiss.versao_tiss}
                            {resultado.config_tiss.versao_tuss ? ` · TUSS ${resultado.config_tiss.versao_tuss}` : ''}
                            {resultado.config_tiss.politica_guia ? ` · ${resultado.config_tiss.politica_guia}` : ''}
                        </span>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                        <input
                            type="text"
                            inputMode="numeric"
                            maxLength={7}
                            placeholder="CNES opcional (7 díg.)"
                            value={cnesOverride}
                            onChange={e => setCnesOverride(e.target.value.replace(/\D/g, '').slice(0, 7))}
                            className="w-36 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                            title="Sobrepõe temporariamente o CNES caso ainda não esteja salvo em Credenciais"
                        />
                        <button
                            type="button"
                            onClick={() => executarChecklist()}
                            disabled={carregando || !numeroLote}
                            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs flex items-center gap-1 disabled:opacity-50"
                            title="Revalidar checklist V1–V9"
                        >
                            <RefreshCw size={12} className={carregando ? 'animate-spin' : ''} />
                            Revalidar
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={() => executarGeracaoXml(false)}
                        disabled={xmlCarregando || !numeroLote}
                        className="px-3 py-1 bg-violet-500/20 hover:bg-violet-500/30 text-violet-300 border border-violet-500/30 rounded-lg text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                        title="Gerar XML TISS na versão vigente do convênio e validar XSD"
                    >
                        {xmlCarregando ? <Loader2 size={13} className="animate-spin" /> : <FileCode2 size={13} />}
                        {xmlCarregando ? 'Gerando XML...' : 'Gerar XML TISS'}
                    </button>

                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1 text-slate-400 hover:text-white rounded"
                        title="Fechar painel TISS"
                    >
                        <X size={15} />
                    </button>
                </div>
            </div>

            {!numeroLote && (
                <div className="text-xs text-amber-300 flex items-center gap-2">
                    <AlertTriangle size={14} /> Este lote ainda não possui número oficial do portal para validação TISS.
                </div>
            )}

            {carregando && (
                <div className="text-xs text-slate-400 flex items-center gap-2 py-1">
                    <Loader2 size={14} className="animate-spin text-sky-400" />
                    Executando validações pré-faturamento TISS (V1–V9)...
                </div>
            )}

            {erro && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2" role="alert">
                    <AlertCircle size={14} className="shrink-0 text-rose-400" />
                    <span>{erro}</span>
                </div>
            )}

            {resultado && !carregando && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 space-y-2">
                        <div className={`text-xs font-semibold flex items-center gap-1.5 ${resultado.apto ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {resultado.apto ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
                            {resultado.apto
                                ? `Lote apto para XML TISS (${resultado.resumo})`
                                : `Pendências pré-lote detectadas (${resultado.resumo})`}
                        </div>

                        <ul className="space-y-1 max-h-44 overflow-y-auto pr-1">
                            {(resultado.validacoes || []).map(v => (
                                <li key={v.codigo} className="flex items-start gap-2 text-xs">
                                    <span className={v.ok ? 'text-emerald-400 shrink-0 mt-0.5' : 'text-amber-400 shrink-0 mt-0.5'}>
                                        {v.ok ? <CheckCircle size={13} /> : <AlertTriangle size={13} />}
                                    </span>
                                    <span className="font-mono text-[11px] text-slate-500 shrink-0">{v.codigo}</span>
                                    <span className={v.ok ? 'text-slate-400' : 'text-slate-200 font-medium'}>
                                        {v.detalhe}
                                        {!v.ok && v.codigo === 'V3' && (
                                            <Link
                                                to="/credenciais"
                                                className="ml-2 text-sky-400 hover:text-sky-300 underline font-normal"
                                            >
                                                Cadastrar CNES em Credenciais →
                                            </Link>
                                        )}
                                        {!v.ok && (v.codigo === 'V1' || v.codigo === 'V2' || v.codigo === 'V9') && (
                                            <Link
                                                to="/gestao-convenios"
                                                className="ml-2 text-sky-400 hover:text-sky-300 underline font-normal"
                                            >
                                                Configurar em Convênios →
                                            </Link>
                                        )}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="space-y-2">
                        {pendAnexo && (
                            <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 flex items-center justify-between gap-3">
                                <div className="flex items-start gap-2 text-xs">
                                    <Paperclip
                                        size={14}
                                        className={pendAnexo.itens_sem_anexo > 0 ? 'text-amber-400 shrink-0 mt-0.5' : 'text-emerald-400 shrink-0 mt-0.5'}
                                    />
                                    <div>
                                        <div className="font-semibold text-slate-200">
                                            Anexos das Guias no Lote
                                        </div>
                                        <div className="text-slate-400 mt-0.5">
                                            <span className="text-emerald-400 font-semibold">{pendAnexo.itens_com_anexo}</span> com anexo ·{' '}
                                            <span className={pendAnexo.itens_sem_anexo > 0 ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
                                                {pendAnexo.itens_sem_anexo} sem anexo
                                            </span>{' '}
                                            ({pendAnexo.guias_sem_anexo} guia(s) pendente(s) de PDF)
                                        </div>
                                    </div>
                                </div>
                                {pendAnexo.itens_sem_anexo > 0 && onFiltrarSemAnexo && (
                                    <button
                                        type="button"
                                        onClick={onFiltrarSemAnexo}
                                        className="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-medium whitespace-nowrap"
                                    >
                                        Filtrar sem anexo
                                    </button>
                                )}
                            </div>
                        )}

                        {xmlResultado && (
                            <div className="bg-slate-900/70 border border-violet-500/30 rounded-lg p-3 space-y-1.5">
                                <div className="text-xs font-semibold text-violet-300 flex items-center gap-1.5">
                                    <FileCode2 size={14} />
                                    XML TISS {xmlResultado.versao_tiss} gerado — {xmlResultado.total_guias} guias · {xmlResultado.total_itens} itens · R$ {(xmlResultado.valor_total ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} · ANS {xmlResultado.registro_ans}
                                </div>
                                <ul className="space-y-1 max-h-28 overflow-y-auto">
                                    {(xmlResultado.arquivos || []).map(a => (
                                        <li key={a.arquivo} className="text-[11px] text-slate-300 flex items-center gap-2 font-mono">
                                            <span
                                                className={a.xsd_ok === true ? 'text-emerald-400' : a.xsd_ok === false ? 'text-rose-400' : 'text-sky-400'}
                                                title={
                                                    a.xsd_ok === true
                                                        ? 'Validado contra XSD oficial ANS'
                                                        : a.xsd_ok === false
                                                            ? (a.xsd_erros || []).join(' | ')
                                                            : 'XML bem-formado e com hash MD5 (XSD externo não presente no servidor)'
                                                }
                                            >
                                                {a.xsd_ok === false ? <XCircle size={12} /> : <CheckCircle size={12} />}
                                            </span>
                                            <span>{a.arquivo}</span>
                                            <span className="text-slate-500">
                                                · {a.guias} guias · {a.xsd_ok === true ? 'XSD OK' : a.xsd_ok === false ? 'Erro XSD' : 'XML OK (MD5)'}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                                <p className="text-[10px] text-slate-500">
                                    Arquivos gravados em <span className="font-mono">backend/exports/</span> com hash MD5 e validação XSD.
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
