

export enum StepStatus {
    PENDING,
    QUEUED,
    RUNNING,
    COMPLETED,
    FAILED
}

export enum  workflowStatus {
    PENDING,
    QUEUED,
    RUNNING,
    COMPLETED,
    FAILED
}

export interface step{
    id: string;
    command: string;
    dependsOn?: string[];
}
export interface stepstate{
    status: StepStatus;
    pod_Id?:number;
    started_at?:number;
    finished_at?:number;
    output?:string;
    error?:string;
}

export interface Workflow{
   workflowId: string;
   steps: step[];
   stepStates: Map<string,stepstate>;
   worflowStatus: workflowStatus;
   created_at:number;

}