/**
 * TISS API Service (padronização TISS — plano E6/E7).
 *
 * Backend: routes/tiss.py (prefixo /tiss).
 *   GET  /tiss/config                     → vigências de config_tiss_convenio
 *   PUT  /tiss/config                      → upsert de vigência (admin)
 *   GET  /tiss/lote/{n}/validar            → checklist V1–V9 (read-only)
 *   POST /tiss/lote/{n}/xml                → gera XML TISS (adapter por versão)
 */
import api from './api';

const tissApi = {
    /**
     * Lista as vigências TISS por convênio (filtro opcional de convênio).
     * @returns {Promise<Array>} [{id, id_convenio, versao_tiss, versao_tuss,
     *   politica_guia, opcoes, vigencia_inicio, vigencia_fim, vigente}]
     */
    listarConfig: (idConvenio = null) =>
        api.get('/tiss/config', { params: idConvenio ? { id_convenio: idConvenio } : {} })
            .then(({ data }) => data),

    /**
     * Upsert de vigência (admin): atualiza metadados quando a vigência já
     * existe (mesmo id_convenio + vigencia_inicio) ou cria uma nova (a
     * anterior é encerrada em vigencia_inicio - 1 dia).
     */
    salvarConfig: (payload) =>
        api.put('/tiss/config', payload).then(({ data }) => data),

    /**
     * Checklist pré-lote TISS (V1–V9) — read-only.
     * @param {number} numeroLote - nº oficial do lote (ex.: 94651)
     * @param {number} idConvenio - convênio do lote (IPASGO=6)
     * @param {string|null} cnes - CNES do executante (sobrepõe user_convenios)
     * @returns {Promise<{apto, lote, config_tiss, validacoes, resumo}>}
     */
    validarLote: (numeroLote, idConvenio, cnes = null) =>
        api.get(`/tiss/lote/${numeroLote}/validar`, {
            params: { id_convenio: idConvenio, ...(cnes ? { cnes } : {}) },
        }).then(({ data }) => data),

    /**
     * Gera o XML TISS do lote (adapter pela versão vigente do convênio).
     * @param {boolean} forcar - ignora reprovações do checklist (diagnóstico)
     * @returns {Promise<{apto, registro_ans, cnes, versao_tiss, total_guias,
     *   total_itens, valor_total, arquivos:[{arquivo, guias, valor, hash_md5, xsd_ok, xsd_erros}]}>}
     */
    gerarXmlLote: (numeroLote, idConvenio, cnes = null, forcar = false) =>
        api.post(`/tiss/lote/${numeroLote}/xml`, null, {
            params: { id_convenio: idConvenio, forcar, ...(cnes ? { cnes } : {}) },
        }).then(({ data }) => data),

    /** Domínio ANS Tabela 38 (motivos de glosa — migration 0126). */
    listarTabela38: () =>
        api.get('/tiss/tabela38').then(({ data }) => data),

    /** Domínio CBO de ocupações da saúde (migration 0126 / seed E6). */
    listarCbo: () =>
        api.get('/tiss/cbo').then(({ data }) => data),
};

export default tissApi;
