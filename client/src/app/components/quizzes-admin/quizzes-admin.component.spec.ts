import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { EMPTY } from 'rxjs';
import { QuizzesAdminComponent } from './quizzes-admin.component';
import {
  AppUserService, ClassGroupService, GradeService, HomeworkParticipationService, QuizAdminService, StageService, SubjectService
} from '../../services/admin';
import { HomeworkService } from '../../services/homework.service';
import { TeacherQuizService } from '../../services/teacher-quiz.service';
import { NotificationService } from '../../services/notification.service';
import { HomeworkAssignment } from '../../models';

/** A service with nothing in it: the screen loads every tab when it opens, and only the assignments matter here. */
function emptyService(answers: Record<string, unknown> = {}): object {
  return new Proxy(answers, {
    get: (target, name) => {
      if (typeof name !== 'string' || name in target) return Reflect.get(target, name);
      if (name.startsWith('count')) return async () => 0;
      if (/^(list|fetch|get)/.test(name)) return async () => ({ items: [], nextCursor: undefined });
      return undefined;
    }
  });
}

/**
 * The assignments table's QUIZ column. A bank quiz and a teacher's quiz are
 * numbered separately by the API, so both can be number 5; each row must show
 * the name of its own.
 */
describe('QuizzesAdminComponent assignment quiz names', () => {
  const bankRow = { id: '1', title: 'Bank work', quizSource: 'bank', quizId: 5 } as HomeworkAssignment;
  const teacherRow = { id: '2', title: 'Teacher work', quizSource: 'custom', quizId: 0, customQuizId: '5' } as HomeworkAssignment;

  let rows: HomeworkAssignment[];
  let component: QuizzesAdminComponent;

  beforeEach(() => {
    rows = [];
    TestBed.configureTestingModule({
      providers: [
        // Without its template: only the column's own logic is exercised.
        QuizzesAdminComponent,
        { provide: QuizAdminService, useValue: emptyService({ getQuiz: async (id: number) => ({ id, name: 'Bank quiz' }) }) },
        { provide: TeacherQuizService, useValue: emptyService({ getById: async (id: string) => ({ id, name: 'Teacher quiz' }) }) },
        { provide: HomeworkService, useValue: emptyService({ listAll: async () => ({ items: rows, nextCursor: undefined }) }) },
        ...[StageService, ClassGroupService, SubjectService, GradeService, AppUserService, HomeworkParticipationService]
          .map(service => ({ provide: service, useValue: emptyService() })),
        { provide: NotificationService, useValue: { error: () => undefined } },
        { provide: ActivatedRoute, useValue: { queryParamMap: EMPTY } },
        { provide: Router, useValue: {} },
        { provide: TranslateService, useValue: { instant: (key: string) => key, translate: (key: string) => signal(key) } }
      ]
    });
    component = TestBed.inject(QuizzesAdminComponent);
  });

  async function show(page: HomeworkAssignment[]): Promise<void> {
    rows = page;
    await component.homeworkList.reload();
  }

  it('names both when a bank quiz and a teacher quiz on one page share a number', async () => {
    await show([bankRow, teacherRow]);

    expect(component.assignmentQuizName(bankRow)).toBe('Bank quiz');
    expect(component.assignmentQuizName(teacherRow)).toBe('Teacher quiz');
  });

  it('still fetches a name when the other kind with the same number was seen first', async () => {
    await show([teacherRow]);
    await show([bankRow]);

    expect(component.assignmentQuizName(bankRow)).toBe('Bank quiz');
    expect(component.assignmentQuizName(teacherRow)).toBe('Teacher quiz');
  });
});
