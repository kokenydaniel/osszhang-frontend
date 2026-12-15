import { ApiClient } from './api-client';
import {
  AiFinanceClient,
  AiReceiptClient,
  AuthClient,
  BudgetClient,
  BusinessClient,
  DebtsClient,
  HouseholdClient,
  InvestmentsClient,
  MetersClient,
  SavingsClient,
  UtilitiesClient,
  WalletClient,
  SubscriptionClient,
  AdminClient,
  AttachmentsClient,
  PocketMoneyClient,
  InsuranceClient,
  RentalClient,
  FeedbackClient,
  ReceivablesClient,
  HelpAssistantClient,
  PushNotificationsClient,
  BankClient,
  SharingClient,
  SecurityClient,
} from './clients';
import { API_URL } from './public-env';

export class ApiClientFacade extends ApiClient {
  readonly auth: AuthClient;
  readonly household: HouseholdClient;
  readonly budget: BudgetClient;
  readonly utilities: UtilitiesClient;
  readonly meters: MetersClient;
  readonly business: BusinessClient;
  readonly debts: DebtsClient;
  readonly savings: SavingsClient;
  readonly investments: InvestmentsClient;
  readonly aiFinance: AiFinanceClient;
  readonly aiReceipt: AiReceiptClient;
  readonly wallets: WalletClient;
  readonly subscription: SubscriptionClient;
  readonly admin: AdminClient;
  readonly attachments: AttachmentsClient;
  readonly pocketMoney: PocketMoneyClient;
  readonly insurance: InsuranceClient;
  readonly rental: RentalClient;
  readonly feedback: FeedbackClient;
  readonly receivables: ReceivablesClient;
  readonly helpAssistant: HelpAssistantClient;
  readonly pushNotifications: PushNotificationsClient;
  readonly bank: BankClient;
  readonly sharing: SharingClient;
  readonly security: SecurityClient;

  constructor(baseUrl: string = API_URL) {
    super(baseUrl);
    this.auth = new AuthClient(this);
    this.household = new HouseholdClient(this);
    this.budget = new BudgetClient(this);
    this.utilities = new UtilitiesClient(this);
    this.meters = new MetersClient(this);
    this.business = new BusinessClient(this);
    this.debts = new DebtsClient(this);
    this.savings = new SavingsClient(this);
    this.investments = new InvestmentsClient(this);
    this.aiFinance = new AiFinanceClient(this);
    this.aiReceipt = new AiReceiptClient(this);
    this.wallets = new WalletClient(this);
    this.subscription = new SubscriptionClient(this);
    this.admin = new AdminClient(this);
    this.attachments = new AttachmentsClient(this);
    this.pocketMoney = new PocketMoneyClient(this);
    this.insurance = new InsuranceClient(this);
    this.rental = new RentalClient(this);
    this.feedback = new FeedbackClient(this);
    this.receivables = new ReceivablesClient(this);
    this.helpAssistant = new HelpAssistantClient(this);
    this.pushNotifications = new PushNotificationsClient(this);
    this.bank = new BankClient(this);
    this.sharing = new SharingClient(this);
    this.security = new SecurityClient(this);
  }
}

export const apiClient = new ApiClientFacade();
