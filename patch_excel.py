import sys
import re

with open('/Users/sebas/Dev/workspace-talentum/backend/src/services/dashboard.service.ts', 'r') as f:
    content = f.read()

import_statement = "import * as ExcelJS from 'exceljs';\n"
if "import * as ExcelJS" not in content:
    content = content.replace("import * as XLSX from 'xlsx';", "import * as XLSX from 'xlsx';\n" + import_statement)


buildExcelWorkbook_code = """
  private async buildExcelWorkbook(
    campaign: { name: string; slug: string; company: { name: string; slug: string } },
    groupBy: string,
    progress: any,
    results: any,
    rawResponsesRows: any[]
  ): Promise<ExcelJS.Workbook> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Talentum';
    workbook.created = new Date();

    const applyStylesToSheet = (ws: ExcelJS.Worksheet, jsonRows: any[]) => {
      if (jsonRows.length === 0) return;
      const headers = Object.keys(jsonRows[0]);
      
      ws.columns = headers.map((h) => ({
        header: h,
        key: h,
        width: Math.max(15, h.length + 5)
      }));

      ws.addRows(jsonRows);

      const headerRow = ws.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF2F75B5' }
      };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
      
      ws.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: headers.length }
      };
    };

    const addSheet = (data: any[], name: string) => {
      if (data.length === 0) return;
      const ws = workbook.addWorksheet(name);
      applyStylesToSheet(ws, data);
    };

    const summaryRows = results.overall.map((row: any) => ({
      Grupo: row.groupLabel,
      ClaveGrupo: row.groupKey,
      Respondentes: row.submittedRespondents,
      RespuestasNumericas: row.answerCount,
      Promedio: row.averageScore
    }));

    const sectionRows = results.sections.map((row: any) => ({
      Grupo: row.groupKey,
      Seccion: row.sectionKey,
      RespuestasNumericas: row.answerCount,
      Promedio: row.averageScore
    }));

    const questionRows = results.questions.map((row: any) => ({
      Grupo: row.groupKey,
      Seccion: row.sectionKey,
      Pregunta: row.questionKey,
      RespuestasNumericas: row.answerCount,
      Promedio: row.averageScore
    }));

    const metaRows = [
      { Clave: 'Encuesta', Valor: campaign.name },
      { Clave: 'Slug', Valor: campaign.slug },
      { Clave: 'Empresa', Valor: campaign.company.name },
      { Clave: 'Agrupación', Valor: groupBy },
      { Clave: 'Umbral de anonimato', Valor: String(DASHBOARD_ANONYMITY_MIN_COUNT) },
      { Clave: 'Grupos suprimidos por anonimato', Valor: String(progress.suppressedGroups) }
    ];

    const safeAddSheet = (data: any[], name: string, defaultHeaders: string[]) => {
      if (data.length === 0) {
        const emptyRow: any = {};
        defaultHeaders.forEach(h => emptyRow[h] = '');
        addSheet([emptyRow], name);
      } else {
        addSheet(data, name);
      }
    }

    addSheet(metaRows, 'Información General');
    safeAddSheet(summaryRows, 'Resumen General', ['Grupo', 'ClaveGrupo', 'Respondentes', 'RespuestasNumericas', 'Promedio']);
    safeAddSheet(sectionRows, 'Promedios por Sección', ['Grupo', 'Seccion', 'RespuestasNumericas', 'Promedio']);
    safeAddSheet(questionRows, 'Promedios por Pregunta', ['Grupo', 'Seccion', 'Pregunta', 'RespuestasNumericas', 'Promedio']);
    
    if (rawResponsesRows.length > 0) {
      addSheet(rawResponsesRows, 'Respuestas Detalladas');
    }

    return workbook;
  }
"""

content = re.sub(
    r"const rawResponsesRows = await this\.fetchRawResponsesRows\([^;]+\);.*?XLSX\.writeFile\(workbook, filePath, \{ compression: true \}\);",
    r"""const rawResponsesRows = await this.fetchRawResponsesRows(
      job.surveyCampaign.id,
      job.groupBy,
      progress.eligibleGroupKeys,
      progress.rows.length === 0 && progress.aggregateVisible ? 'Total campaña' : null
    );

    const workbook = await this.buildExcelWorkbook(
      job.surveyCampaign,
      job.groupBy,
      progress,
      results,
      rawResponsesRows
    );

    const exportDir = ensureExportDir();
    const safeSlug = normalizeSlug(job.surveyCampaign.slug) || 'survey';
    const fileName = `dashboard-export-${safeSlug}-${Date.now()}-${randomUUID().slice(0, 8)}.xlsx`;
    const filePath = path.resolve(exportDir, fileName);

    await workbook.xlsx.writeFile(filePath);""",
    content,
    flags=re.DOTALL
)

content = re.sub(
    r"const workbook = XLSX\.utils\.book_new\(\);.*?const buffer = XLSX\.write\(workbook, \{ type: 'buffer', bookType: 'xlsx', compression: true \}\) as Buffer;",
    r"""const rawResponsesRows = await this.fetchRawResponsesRows(
      campaign.id,
      input.groupBy,
      progress.eligibleGroupKeys,
      progress.rows.length === 0 && progress.aggregateVisible ? 'Total campaña' : null
    );

    const workbook = await this.buildExcelWorkbook(
      campaign,
      input.groupBy,
      progress,
      results,
      rawResponsesRows
    );

    const buffer = await workbook.xlsx.writeBuffer() as Buffer;""",
    content,
    flags=re.DOTALL
)

content = content.replace("private async generateAnonymizedExcelForJob(jobId: string) {", buildExcelWorkbook_code + "\n  private async generateAnonymizedExcelForJob(jobId: string) {")

with open('/Users/sebas/Dev/workspace-talentum/backend/src/services/dashboard.service.ts', 'w') as f:
    f.write(content)
