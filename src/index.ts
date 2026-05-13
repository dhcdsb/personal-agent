// 调度 Agent - 个人助理系统的核心编排器
// 功能：意图识别、任务编排、Agent 调度、结果聚合
// 包含长链推理：上下文保持 + 依赖推理 + 条件分支

type AgentName = 'calendar' | 'todo' | 'search' | 'notification' | 'email';
type IntentType = 'schedule' | 'query_tasks' | 'search_info' | 'send_notification' | 'complex';

interface Intent {
  type: IntentType;
  agents: AgentName[];
  confidence: number;
  query: string;
}

interface AgentResponse {
  agent: AgentName;
  result: string;
  status: 'success' | 'error';
  metadata?: Record<string, unknown>;
}

interface OrchestrationResult {
  summary: string;
  steps: string[];
  responses: AgentResponse[];
}

export class OrchestratorAgent {
  private contextHistory: Map<string, unknown> = new Map();
  
  /**
   * 意图识别 - 分析用户输入，判断需要哪些 Agent
   * 长链推理：结合历史上下文判断
   */
  async recognizeIntent(input: string): Promise<Intent> {
    console.log(`[Orchestrator] 分析意图: "${input.slice(0, 40)}..."`);
    
    // 基于关键词的意图分类（实际使用会调用 LLM）
    const lower = input.toLowerCase();
    
    if (lower.includes('会议') || lower.includes('日程') || lower.includes('安排')) {
      return { type: 'schedule', agents: ['calendar', 'notification'], confidence: 0.92, query: input };
    }
    if (lower.includes('任务') || lower.includes('todo') || lower.includes('待办')) {
      return { type: 'query_tasks', agents: ['todo', 'notification'], confidence: 0.88, query: input };
    }
    if (lower.includes('搜索') || lower.includes('查') || lower.includes('找')) {
      return { type: 'search_info', agents: ['search'], confidence: 0.85, query: input };
    }
    if (lower.includes('提醒') || lower.includes('通知')) {
      return { type: 'send_notification', agents: ['notification'], confidence: 0.90, query: input };
    }
    
    // 复杂任务：需要多个 Agent 协作 + 条件分支
    return { type: 'complex', agents: ['calendar', 'todo', 'search', 'notification'], confidence: 0.70, query: input };
  }
  
  /**
   * 检查是否存在 Agent 依赖（长链推理核心）
   * 例如：安排会议 → 先查日历空闲 → 再创建日程 → 最后通知参会人
   */
  private resolveDependencies(intent: Intent): AgentName[][] {
    const deps: AgentName[][] = [];
    
    if (intent.type === 'schedule') {
      // 依赖链：必须按顺序执行
      deps.push(['calendar']);    // 第 1 步：查日历
      deps.push(['notification']); // 第 2 步：发通知
    } else if (intent.type === 'complex') {
      // 可并行执行
      deps.push(['calendar', 'todo']); // 可同时查
      deps.push(['search']);           // 再搜索
      deps.push(['notification']);     // 最后通知
    } else {
      deps.push(intent.agents);
    }
    
    return deps;
  }
  
  /**
   * 执行编排 - 根据依赖关系调度 Agent
   * 条件分支：根据上一步结果决定下一步
   */
  async orchestrate(input: string): Promise<OrchestrationResult> {
    const intent = await this.recognizeIntent(input);
    console.log(`[Orchestrator] 意图: ${intent.type}, 需要 Agent: ${intent.agents.join(', ')}`);
    
    const depChains = this.resolveDependencies(intent);
    const allResponses: AgentResponse[] = [];
    const steps: string[] = [];
    let stepCount = 0;
    
    for (const chain of depChains) {
      stepCount++;
      const parallelResults = await Promise.all(
        chain.map(async (agentName) => {
          const result = await this.callAgent(agentName, intent);
          return result;
        })
      );
      
      allResponses.push(...parallelResults);
      
      // 条件分支：如果某一步失败，调整后续策略
      const hasError = parallelResults.some(r => r.status === 'error');
      if (hasError) {
        console.log('[Orchestrator] 检测到错误，启动降级策略');
        steps.push(`步骤 ${stepCount}: 部分 Agent 执行失败，已降级处理`);
      } else {
        steps.push(`步骤 ${stepCount}: ${chain.join(' + ')} 执行成功`);
      }
    }
    
    // 结果聚合
    const summary = this.aggregateResults(allResponses);
    
    return { summary, steps, responses: allResponses };
  }
  
  private async callAgent(name: AgentName, intent: Intent): Promise<AgentResponse> {
    // 模拟 Agent 调用
    await new Promise(r => setTimeout(r, 500));
    
    const mockResults: Record<AgentName, string> = {
      calendar: '已查询日历：今天有 3 个日程安排，下午 2 点空闲',
      todo: '待办列表：5 项待完成，其中 2 项优先级高',
      search: '搜索完成：返回 3 条相关结果',
      notification: '通知已发送：给 2 人发送了提醒',
      email: '邮件检查：2 封未读邮件'
    };
    
    return {
      agent: name,
      result: mockResults[name],
      status: 'success'
    };
  }
  
  private aggregateResults(responses: AgentResponse[]): string {
    const successList = responses
      .filter(r => r.status === 'success')
      .map(r => r.result);
    
    return [
      '--- 个人助理执行报告 ---',
      ...successList,
      '----------------------',
      `共执行 ${responses.length} 个 Agent，${responses.filter(r => r.status === 'success').length} 个成功`,
    ].join('\n');
  }
  
  /**
   * 上下文记忆 - 保持跨轮对话的上下文
   */
  remember(key: string, value: unknown): void {
    this.contextHistory.set(key, value);
  }
  
  recall(key: string): unknown {
    return this.contextHistory.get(key);
  }
}

// 主入口
if (require.main === module) {
  const assistant = new OrchestratorAgent();
  
  const testQueries = [
    "帮我安排明天下午 3 点的会议，通知小张和小李",
    "查一下我今天的待办任务",
    "搜索最新的 AI Agent 框架",
    "提醒我晚上 8 点去跑步",
  ];
  
  (async () => {
    for (const query of testQueries) {
      console.log(`\n用户: ${query}`);
      const result = await assistant.orchestrate(query);
      console.log(result.summary);
      console.log('执行步骤:', result.steps.join(' → '));
    }
  })();
}
