import express from "express"
import { exec } from "child_process"
import {
    type Workflow,
    type stepstate,
    StepStatus,
    workflowStatus,
    type step
} from "./types"
import { exitCode, stderr, stdout } from "process";
import { executeCommand } from "./Kubernetes";


const app = express();
app.use(express.json());

const workflowStore = new Map<string, Workflow>();

interface QueueItem {
    workflowId: string;
    step: step;
}

const stepsQueued: QueueItem[] = [];
let workerRunning = false;

app.post("/workflows", (req, res) => {
    const data = req.body;

    if (data) {
        const steps = data.steps;
        const stepStates = new Map<string, stepstate>();

        for (const step of data.steps) {
            stepStates.set(step.id, {
                status: StepStatus.PENDING
            });
        }

        const workflow: Workflow = {
            workflowId: data.workflowId,
            steps: data.steps,
            stepStates,
            worflowStatus: workflowStatus.PENDING,
            created_at: Date.now()

        }

        workflowStore.set(workflow.workflowId, workflow);


        const readysteps = getReadysteps(workflow);
        for (const step of readysteps) {
            workflow.stepStates.get(step.id)!.status = StepStatus.QUEUED;
            stepsQueued.push({ workflowId: workflow.workflowId, step });
        }
        if (!workerRunning) {
            processQueuedSteps();
            workerRunning = true;
        }
        // console.log(workflowStore);
        // console.log(workflowStore.get(data.workflowId)?.stepStates);
        // console.log(workflowStore.get(data.workflowId)?.steps);
        // const result = exceute_the_steps(steps);
        res.json({
            message: "received the commnads successfully",
            // result
        })
    }
    else {
        console.log("error");
        res.json({
            message: "error"
        });
    }

})

async function processQueuedSteps() {
    if (stepsQueued.length === 0) {
        workerRunning = false;
        return;
    }

    const item = stepsQueued.shift()!;
    const workflow = workflowStore.get(item.workflowId)!;

    if (workflow.worflowStatus === workflowStatus.PENDING) {
        workflow.worflowStatus = workflowStatus.RUNNING;
    }

    const step = item.step;
    const state = workflow.stepStates.get(step.id)!;

    state.status = StepStatus.RUNNING;
    state.started_at = Date.now();

    try {
        const result = await executeCommand(step.command);

        state.output = result.output;
        state.error = result.error;
        state.finished_at = Date.now();
        state.status = StepStatus.COMPLETED;
    } catch (err) {
        state.status = StepStatus.FAILED;
        state.finished_at = Date.now();
        state.error = String(err);

        processQueuedSteps();
        return;
    }

    const allCompleted = [...workflow.stepStates.values()].every(
        state => state.status === StepStatus.COMPLETED
    );

    if (allCompleted) {
        workflow.worflowStatus = workflowStatus.COMPLETED;
        console.log(`Workflow ${workflow.workflowId} COMPLETED`);
    }

    const readySteps = getReadysteps(workflow);

    for (const step of readySteps) {
        workflow.stepStates.get(step.id)!.status = StepStatus.QUEUED;
        stepsQueued.push({
            workflowId: workflow.workflowId,
            step,
        });
    }

    processQueuedSteps();
}

function getReadysteps(workflow: Workflow): step[] {
    const steps = workflow.steps;
    const stepstatus = workflow.stepStates;
    const readysteps: step[] = [];

    for (const step of steps) {

        if (stepstatus.get(step.id)?.status !== StepStatus.PENDING) {
            continue;
        }

        if (!step.dependsOn || step.dependsOn.length === 0) {
            readysteps.push(step);
            continue;
        }

        var CanAdd = true;
        for (const dependency of step.dependsOn) {
            if (stepstatus.get(dependency)?.status !== StepStatus.COMPLETED) {
                CanAdd = false;
                break;
            }
        }

        if (CanAdd) readysteps.push(step);
    }

    return readysteps;
}

// function exceute_the_steps(array: step[]) {
//     const graph = new Map<string, string[]>();
//     const indegree = new Map<string, number>();
//     const cmds = new Map<string, string>();


//     for (let i = 0; i < array.length; i++) {
//         const id = array[i]?.id;
//         const command = array[i]?.command;
//         graph.set(id, []);
//         indegree.set(id, 0);
//         cmds.set(id, command);
//     }

//     for (let i = 0; i < array.length; i++) {
//         const id = array[i]?.id;
//         if (array[i]?.dependsOn) {
//             const dependsOn: string[] = array[i]?.dependsOn;
//             for (const dependency of dependsOn) {
//                 graph.get(dependency)?.push(id);
//                 const current = indegree.get(id) ?? 0;
//                 indegree.set(id, (current + 1));
//             }
//         }
//     }

//     const queue: string[] = [];

//     for (const [key, value] of indegree) {
//         if (value === 0) {
//             queue.push(key);
//         }
//     }

//     return TopoSort(queue, cmds, graph, indegree);

// }

// function TopoSort(queue: string[], cmds: Map<string, string>, graph: Map<string, string[]>, indegree: Map<string, number>) {
//     const result: { id: string, command: string | undefined }[] = [];
//     while (queue.length > 0) {
//         const node = queue.shift()!;
//         result.push({
//             id: node,
//             command: cmds.get(node),
//         })
//         // console.log(node);
//         // console.log(cmds.get(node));
//         const neighbours = graph.get(node) ?? [];
//         if (neighbours.length > 0) {
//             for (const next_nodes of neighbours) {
//                 let current = indegree.get(next_nodes) ?? 0;
//                 current = current - 1;
//                 indegree.set(next_nodes, current);
//                 if (current === 0) queue.push(next_nodes);

//             }
//         }
//     }
//     return result;
// }


app.listen(3000, () => {
    console.log("server is running")
});