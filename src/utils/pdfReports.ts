import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Allocation, School, SchoolClass, Subject, Teacher } from '../types';
import { formatDateBr, formatHours } from './formatters';

function addInstitutionalHeader(
  doc: jsPDF,
  school: School,
  reportTitle: string,
  subtitle: string,
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const generatedAt = new Date().toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(school.schoolName, 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `INEP: ${school.inep}  |  ${school.city} - ${school.state}  |  Diretor(a): ${school.directorName}`,
    14,
    18,
  );
  doc.text(`Emitido em ${generatedAt}`, pageWidth - 14, 18, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(reportTitle, 14, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, 14, 44);

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 48, pageWidth - 14, 48);

  return 54;
}

function addPageFooters(doc: jsPDF, school: School): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, pageHeight - 14, pageWidth - 14, pageHeight - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${school.schoolName} — INEP ${school.inep} — SigeEscolar`,
      14,
      pageHeight - 9,
    );
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - 14, pageHeight - 9, {
      align: 'right',
    });
  }
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const typedDoc = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return typedDoc.lastAutoTable?.finalY ?? fallback;
}

export function exportTeachersReportPdf(
  school: School,
  teachers: Teacher[],
  classes: SchoolClass[],
  subjects: Subject[],
  allocations: Allocation[],
  selectedTeacherId: string,
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const targetTeachers =
    selectedTeacherId === 'all'
      ? teachers
      : teachers.filter((t) => t.id === selectedTeacherId);

  let y = addInstitutionalHeader(
    doc,
    school,
    'Relatório de Lotação por Professor',
    selectedTeacherId === 'all'
      ? `Distribuição completa do corpo docente (${targetTeachers.length} professores)`
      : `Ficha individual de lotação — ${targetTeachers[0]?.fullName ?? ''}`,
  );

  if (targetTeachers.length === 0) {
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text('Nenhum professor encontrado para o filtro selecionado.', 14, y + 6);
  } else {
    targetTeachers.forEach((teacher, idx) => {
      if (idx > 0 && y > 225) {
        doc.addPage();
        y = 20;
      }

      const teacherAllocs = allocations
        .filter((a) => a.teacherId === teacher.id)
        .map((a) => ({
          alloc: a,
          cls: classMap.get(a.classId),
          sub: subjectMap.get(a.subjectId),
        }))
        .sort((a, b) => (a.cls?.name ?? '').localeCompare(b.cls?.name ?? ''));

      const allocatedRegencia = teacherAllocs.reduce((sum, item) => sum + item.alloc.workload, 0);
      const remaining = Math.max(0, Math.round((teacher.regenciaHours - allocatedRegencia) * 100) / 100);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${teacher.fullName} — CPF: ${teacher.cpf}`, 14, y);
      y += 5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Área: ${teacher.areaAtuacao}  |  Situação: ${teacher.situacao}  |  Tel: ${teacher.telefone}  |  Entrada: ${formatDateBr(teacher.dataEntrada)}`,
        14,
        y,
      );
      y += 4.5;
      doc.text(
        `Regência: ${formatHours(allocatedRegencia)} / ${formatHours(teacher.regenciaHours)} (Saldo: ${formatHours(remaining)})  |  Planejamento: ${formatHours(teacher.planejamentoHours)}  |  Total: ${formatHours(teacher.totalHours)}`,
        14,
        y,
      );
      y += 3;

      autoTable(doc, {
        startY: y,
        head: [['Turma', 'Disciplina', 'Parte Curricular', 'Carga Horária']],
        body:
          teacherAllocs.length > 0
            ? teacherAllocs.map((item) => [
                item.cls?.name ?? 'Turma removida',
                item.sub?.name ?? 'Disciplina removida',
                item.sub?.category ?? '—',
                formatHours(item.alloc.workload),
              ])
            : [['Sem turmas lotadas até o momento', '—', '—', '0h']],
        theme: 'grid',
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 8.5,
          fontStyle: 'bold',
        },
        bodyStyles: {
          fontSize: 8.5,
          textColor: [30, 41, 59],
        },
        columnStyles: {
          3: { halign: 'right', fontStyle: 'bold' },
        },
        margin: { left: 14, right: 14 },
      });

      y = getLastTableY(doc, y + 14) + 10;
    });
  }

  addPageFooters(doc, school);
  const slug = selectedTeacherId === 'all' ? 'geral' : 'individual';
  doc.save(`relatorio-professores-${slug}-${school.inep}.pdf`);
}

export function exportClassesReportPdf(
  school: School,
  classes: SchoolClass[],
  subjects: Subject[],
  teachers: Teacher[],
  allocations: Allocation[],
  selectedClassId: string,
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  const targetClasses =
    selectedClassId === 'all'
      ? classes
      : classes.filter((c) => c.id === selectedClassId);

  let y = addInstitutionalHeader(
    doc,
    school,
    'Relatório de Grade Curricular e Lotação por Turma',
    selectedClassId === 'all'
      ? `Grade completa de todas as turmas (${targetClasses.length} turmas)`
      : `Grade curricular completa — ${targetClasses[0]?.name ?? ''}`,
  );

  if (targetClasses.length === 0) {
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text('Nenhuma turma encontrada para o filtro selecionado.', 14, y + 6);
  } else {
    targetClasses.forEach((cls, idx) => {
      if (idx > 0 && y > 220) {
        doc.addPage();
        y = 20;
      }

      const classSubjects = cls.subjectIds
        .map((id) => subjectMap.get(id))
        .filter((s): s is Subject => Boolean(s));

      const rows = classSubjects.map((sub) => {
        const alloc = allocations.find((a) => a.classId === cls.id && a.subjectId === sub.id);
        const teacher = alloc ? teacherMap.get(alloc.teacherId) : undefined;
        return [
          sub.name,
          sub.category,
          formatHours(sub.workload),
          teacher ? teacher.fullName : 'Pendente de lotação',
          teacher ? 'Lotada' : 'Pendente',
        ];
      });

      const allocatedCount = classSubjects.filter((sub) =>
        allocations.some((a) => a.classId === cls.id && a.subjectId === sub.id),
      ).length;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${cls.name}`, 14, y);
      y += 5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Carga Horária Total: ${formatHours(cls.totalWorkload)}  |  Disciplinas: ${classSubjects.length}  |  Lotadas: ${allocatedCount}/${classSubjects.length}`,
        14,
        y,
      );
      y += 3;

      autoTable(doc, {
        startY: y,
        head: [['Disciplina', 'Parte Curricular', 'Carga Horária', 'Professor Lotado', 'Situação']],
        body: rows.length > 0 ? rows : [['Nenhuma disciplina vinculada', '—', '0h', '—', '—']],
        theme: 'grid',
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontSize: 8.5,
          fontStyle: 'bold',
        },
        bodyStyles: {
          fontSize: 8.5,
          textColor: [30, 41, 59],
        },
        columnStyles: {
          2: { halign: 'right', fontStyle: 'bold' },
        },
        margin: { left: 14, right: 14 },
      });

      y = getLastTableY(doc, y + 14) + 10;
    });
  }

  addPageFooters(doc, school);
  const slug = selectedClassId === 'all' ? 'todas' : 'turma';
  doc.save(`relatorio-grade-turmas-${slug}-${school.inep}.pdf`);
}

export function exportSubjectsReportPdf(
  school: School,
  subjects: Subject[],
  classes: SchoolClass[],
  teachers: Teacher[],
  allocations: Allocation[],
  selectedSubjectId: string,
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const teacherMap = new Map(teachers.map((t) => [t.id, t]));

  const targetSubjects =
    selectedSubjectId === 'all'
      ? subjects
      : subjects.filter((s) => s.id === selectedSubjectId);

  let y = addInstitutionalHeader(
    doc,
    school,
    'Relatório de Alinhamento Curricular por Disciplina',
    selectedSubjectId === 'all'
      ? `Visão consolidada de oferta e cobertura curricular (${targetSubjects.length} disciplinas)`
      : `Alinhamento curricular — ${targetSubjects[0]?.name ?? ''}`,
  );

  if (targetSubjects.length === 0) {
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text('Nenhuma disciplina encontrada para o filtro selecionado.', 14, y + 6);
  } else {
    const summaryRows = targetSubjects.map((sub) => {
      const offeringClasses = classes.filter((c) => c.subjectIds.includes(sub.id));
      const offeredHours = offeringClasses.length * sub.workload;
      const allocatedHours = offeringClasses.reduce((sum, cls) => {
        const hasAlloc = allocations.some((a) => a.classId === cls.id && a.subjectId === sub.id);
        return sum + (hasAlloc ? sub.workload : 0);
      }, 0);
      const coverage = offeredHours > 0 ? Math.round((allocatedHours / offeredHours) * 100) : 0;

      return [
        sub.name,
        sub.category,
        formatHours(sub.workload),
        String(offeringClasses.length),
        formatHours(offeredHours),
        formatHours(allocatedHours),
        `${coverage}%`,
      ];
    });

    autoTable(doc, {
      startY: y,
      head: [
        [
          'Disciplina',
          'Parte',
          'CH Unit.',
          'Turmas',
          'CH Ofertada',
          'CH Lotada',
          'Cobertura',
        ],
      ],
      body: summaryRows,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontSize: 8.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 8.5,
        textColor: [30, 41, 59],
      },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right', fontStyle: 'bold' },
      },
      margin: { left: 14, right: 14 },
    });

    y = getLastTableY(doc, y + 18) + 10;

    // Detailed class-by-class breakdown
    targetSubjects.forEach((sub) => {
      const offeringClasses = classes.filter((c) => c.subjectIds.includes(sub.id));
      if (offeringClasses.length === 0) return;

      if (y > 235) {
        doc.addPage();
        y = 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(`${sub.name} (${sub.category} · ${formatHours(sub.workload)} por turma)`, 14, y);
      y += 4;

      autoTable(doc, {
        startY: y,
        head: [['Turma', 'Carga Horária', 'Professor Alocado', 'Situação']],
        body: offeringClasses.map((cls) => {
          const alloc = allocations.find((a) => a.classId === cls.id && a.subjectId === sub.id);
          const teacher = alloc ? teacherMap.get(alloc.teacherId) : undefined;
          return [
            cls.name,
            formatHours(sub.workload),
            teacher ? teacher.fullName : 'Pendente',
            teacher ? 'Lotada' : 'Em aberto',
          ];
        }),
        theme: 'grid',
        headStyles: {
          fillColor: [51, 65, 85],
          textColor: [255, 255, 255],
          fontSize: 8,
        },
        bodyStyles: {
          fontSize: 8,
          textColor: [30, 41, 59],
        },
        columnStyles: {
          1: { halign: 'right' },
        },
        margin: { left: 14, right: 14 },
      });

      y = getLastTableY(doc, y + 14) + 8;
    });
  }

  addPageFooters(doc, school);
  const slug = selectedSubjectId === 'all' ? 'geral' : 'disciplina';
  doc.save(`relatorio-alinhamento-curricular-${slug}-${school.inep}.pdf`);
}
