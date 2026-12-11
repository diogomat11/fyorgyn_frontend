import api from '../services/api';

/**
 * Busca TODAS as carteirinhas do tenant paginando o endpoint /carteirinhas/.
 *
 * Por que não um único GET: as páginas montavam a lista de pacientes com
 * `?limit=1000`, mas o endpoint ordena por nome e corta no limite — em tenants
 * com mais de 1000 carteirinhas (ex.: 1697), todos os pacientes depois do corte
 * alfabético sumiam do filtro "Paciente / Carteirinha" e dos lookups locais das
 * linhas de guias/solicitações, exibindo ⚠ "Sem carteirinha cadastrada" para
 * pacientes que TEM carteirinha (incidente YAN LOURENCO GOMES, 2026-12-01).
 *
 * Pagina em blocos de `pageSize` até alcançar `total` (ou resposta curta).
 */
export async function fetchAllCarteirinhas({
    idConvenio = null,
    pageSize = 1000,
    maxPages = 50,
} = {}) {
    const all = [];
    let skip = 0;
    let total = Infinity;
    for (let page = 0; page < maxPages && all.length < total; page++) {
        const params = { limit: pageSize, skip };
        if (idConvenio) params.id_convenio = idConvenio;
        const res = await api.get('/carteirinhas/', { params });
        const payload = res.data || {};
        const batch = Array.isArray(payload) ? payload : (payload.data || []);
        if (!Array.isArray(batch) || batch.length === 0) break;
        all.push(...batch);
        total = typeof payload.total === 'number' ? payload.total : all.length;
        if (batch.length < pageSize) break;
        skip += pageSize;
    }
    return all;
}
