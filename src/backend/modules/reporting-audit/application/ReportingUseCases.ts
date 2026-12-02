import { ForbiddenError, ValidationError } from '../../../shared/domain/errors.js';
import type { IAuditWriter } from '../../../shared/infrastructure/prisma.js';
import type { AuthTokenPayload } from '../../../shared/presentation/httpGuards.js';
import type {
  AdminDashboardDto,
  AuditLogView,
  CreatePurchaseInput,
  FinancialReportDto,
  IReportingRepository,
  PurchaseExpenseView,
  ResetFinancialRecordsResult,
  SellerDashboardDto,
} from '../domain/Reporting.js';

export class ReportingUseCases {
  constructor(
    private readonly repo: IReportingRepository,
    private readonly audit?: IAuditWriter,
  ) {}

  getAdminDashboard(): Promise<AdminDashboardDto> {
    return this.repo.getAdminDashboard();
  }

  getSellerDashboard(sellerId: string): Promise<SellerDashboardDto> {
    return this.repo.getSellerDashboard(sellerId);
  }

  listAuditLogs(limit = 100): Promise<AuditLogView[]> {
    return this.repo.listAuditLogs(limit);
  }

  listPurchases(filter?: { category?: string; paymentMethod?: string; limit?: number }): Promise<PurchaseExpenseView[]> {
    return this.repo.listPurchases(filter);
  }

  async createPurchase(input: Omit<CreatePurchaseInput, 'userId'>, actor: AuthTokenPayload): Promise<PurchaseExpenseView> {
    if (input.qty <= 0 || input.unitCost < 0) {
      throw new ValidationError('Cantidad y costo unitario deben ser válidos.');
    }
    if (input.addStockToPart && !input.partId) {
      throw new ValidationError('Selecciona el repuesto al que ingresará la compra.');
    }
    const created = await this.repo.createPurchase({
      ...input,
      userId: actor.sub,
      description: input.description.trim(),
    });
    await this.audit?.write({
      actorUserId: actor.sub,
      action: 'PURCHASE_REGISTER',
      entity: 'PurchaseExpense',
      entityId: created.id,
      details: {
        purchaseCode: created.purchaseCode,
        category: created.category,
        totalCost: created.totalCost,
        paymentMethod: created.paymentMethod,
      },
    });
    return created;
  }

  async deletePurchase(id: string, actor: AuthTokenPayload): Promise<void> {
    await this.repo.deletePurchase(id, actor.sub);
    await this.audit?.write({
      actorUserId: actor.sub,
      action: 'PURCHASE_DELETE',
      entity: 'PurchaseExpense',
      entityId: id,
      details: {},
    });
  }

  getFinancialReport(anchorDateIso?: string): Promise<FinancialReportDto> {
    return this.repo.getFinancialReport(anchorDateIso);
  }

  async resetFinancialRecords(
    opts: { restoreActiveSalesStock: boolean },
    actor: AuthTokenPayload,
  ): Promise<ResetFinancialRecordsResult> {
    if (actor.role !== 'ADMIN') {
      throw new ForbiddenError('Solo el Administrador puede borrar los registros financieros.');
    }
    const result = await this.repo.resetFinancialRecords({ ...opts, userId: actor.sub });
    await this.audit?.write({
      actorUserId: actor.sub,
      action: 'FINANCIAL_RECORDS_RESET',
      entity: 'FinancialLedger',
      entityId: 'ALL',
      details: { ...result, restoreActiveSalesStock: opts.restoreActiveSalesStock },
    });
    return result;
  }
}
