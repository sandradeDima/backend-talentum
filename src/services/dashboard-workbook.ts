import type { CellValue, Fill, Workbook } from 'exceljs';

const colors = {
  charcoal: 'FF151517',
  panel: 'FF1D1D20',
  lime: 'FFC1FA00',
  light: 'FFF3F2F1',
  paper: 'FFFCFCFA'
};

const fill = (argb: string): Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

type ReportColumn = {
  label: string;
  width: number;
  format?: string;
  note?: string;
};

export const addReportSheet = (
  workbook: Workbook,
  name: string,
  context: string,
  columns: ReportColumn[],
  rows: CellValue[][],
  frozenColumns = 0
) => {
  const headerIndex = 4;
  const sheet = workbook.addWorksheet(name, {
    properties: { tabColor: { argb: colors.lime }, defaultRowHeight: 21 },
    views: [{
      state: 'frozen',
      xSplit: frozenColumns,
      ySplit: headerIndex,
      showGridLines: false
    }]
  });
  sheet.columns = columns.map(({ width, format }) => ({ width, style: { numFmt: format } }));

  for (const [index, text, height, size, background, foreground] of [
    [1, 'COOLTURA  /  TALENTUM', 22, 10, colors.charcoal, colors.lime],
    [2, name, 34, 20, colors.charcoal, colors.light],
    [3, context, 32, 10, colors.light, colors.charcoal]
  ] as const) {
    sheet.mergeCells(index, 1, index, Math.min(3, columns.length));
    const row = sheet.getRow(index);
    row.height = height;
    row.fill = fill(background);
    const title = row.getCell(1);
    title.value = text;
    title.font = { name: 'Aptos', size, bold: index < 3, color: { argb: foreground } };
    title.alignment = { vertical: 'middle', wrapText: true, indent: 1 };
  }

  const header = sheet.getRow(headerIndex);
  header.height = 33;
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1);
    cell.value = column.label;
    cell.font = { name: 'Aptos', size: 11, bold: true, color: { argb: colors.light } };
    cell.fill = fill(colors.panel);
    cell.border = { bottom: { style: 'medium', color: { argb: colors.lime } } };
    cell.alignment = { vertical: 'middle', wrapText: true };
    if (column.note) cell.note = column.note;
  });

  for (const [index, values] of rows.entries()) {
    const row = sheet.addRow(values);
    let lines = 1;
    row.eachCell({ includeEmpty: true }, (cell, column) => {
      cell.fill = fill(index % 2 === 0 ? colors.paper : colors.light);
      cell.font = { name: 'Aptos', size: 11, color: { argb: colors.charcoal } };
      cell.alignment = { vertical: 'middle', wrapText: true };
      if (typeof cell.value === 'string') {
        const width = Math.max(1, (columns[column - 1]?.width ?? 20) - 4);
        const wrappedLines = cell.value.split(/\r?\n/).reduce(
          (total, line) => total + Math.max(1, Math.ceil(line.length / width)), 0
        );
        lines = Math.max(lines, wrappedLines);
      }
    });
    row.height = Math.min(409, 9 + 15 * lines);
  }

  if (rows.length > 0) {
    sheet.autoFilter = {
      from: { row: headerIndex, column: 1 },
      to: { row: headerIndex + rows.length, column: columns.length }
    };
  }
};

const sections: Record<string, string> = {
  leader: 'Liderazgo',
  team: 'Equipo',
  organization: 'Organización',
  final: 'Cierre'
};

export const sectionLabel = (key: string) => Object.hasOwn(sections, key)
  ? sections[key]!
  : 'Otra sección';

export const questionLabel = (key: string, fallback: string): string => {
  if (key === 'final_nps') return 'Recomendación laboral';
  const match = /^(leader|team|organization)_q(\d+)$/.exec(key);
  return match ? `${sectionLabel(match[1]!)} · Pregunta ${match[2]}` : fallback;
};

const metadataLabels: Record<string, string> = {
  age: 'Rango de edad', edad: 'Rango de edad', rangodeedad: 'Rango de edad',
  gender: 'Género', genero: 'Género', sex: 'Sexo', sexo: 'Sexo',
  city: 'Ciudad', ciudad: 'Ciudad',
  nivelcargo: 'Nivel del cargo', niveldecargo: 'Nivel del cargo', joblevel: 'Nivel del cargo',
  cargo: 'Cargo', jobtitle: 'Cargo', position: 'Cargo',
  antiguedadanios: 'Antigüedad (años)', antiguedad: 'Antigüedad', tenure: 'Antigüedad',
  tenureyears: 'Antigüedad (años)', yearsofservice: 'Antigüedad (años)',
  area: 'Área', department: 'Departamento', departamento: 'Departamento',
  location: 'Ubicación', ubicacion: 'Ubicación', country: 'País', pais: 'País',
  region: 'Región', sede: 'Sede', sucursal: 'Sucursal', branch: 'Sucursal',
  shift: 'Turno', turno: 'Turno', contracttype: 'Tipo de contrato', tipodecontrato: 'Tipo de contrato'
};

export const metadataLabel = (key: string, index: number) => {
  const normalized = key.normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  return Object.hasOwn(metadataLabels, normalized)
    ? metadataLabels[normalized]!
    : `Dato adicional ${index}`;
};
