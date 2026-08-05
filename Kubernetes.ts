import * as k8s from "@kubernetes/client-node";

const kc = new k8s.KubeConfig();
kc.loadFromDefault();

const k8sApi = kc.makeApiClient(k8s.CoreV1Api);

function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function createPod(command: string): Promise<string> {
    const podName = `runner-${Date.now()}`;
    console.log("Creating pod...");

    const pod: k8s.V1Pod = {
        apiVersion: "v1",
        kind: "Pod",

        metadata: {
            name: podName,
        },

        spec: {
            restartPolicy: "Never",

            containers: [
                {
                    name: "runner",
                    image: "ubuntu:latest",
                    command: [
                        "sh",
                        "-c",
                        command
                    ]
                }
            ]
        }
    };

    await k8sApi.createNamespacedPod({
        namespace: "default",
        body: pod
    });

    return podName;
}

export async function waitForPod(podName: string): Promise<void> {
     console.log("waiting for  pod...");
    while (true) {
        const pod = await k8sApi.readNamespacedPod({
            name: podName,
            namespace: "default",
        });

        const phase = pod.status?.phase;

        if (phase === "Succeeded") {
            return;
        }

        if (phase === "Failed") {
            throw new Error(`Pod ${podName} failed`);
        }

        await sleep(1000);
    }
}

export async function getPodLogs(podName: string): Promise<string> {
     console.log("Logging for pod...");
    const logs = await k8sApi.readNamespacedPodLog({
        name: podName,
        namespace: "default",
    });

    return logs;
}

export async function deletePod(podName: string): Promise<void> {
     console.log("deleting pod...");
    await k8sApi.deleteNamespacedPod({
        name: podName,
        namespace: "default",
    });
}

export async function executeCommand(command: string) {
    const podName = await createPod(command);

    try {
        await waitForPod(podName);

        const output = await getPodLogs(podName);

        await deletePod(podName);

        return {
            output,
            error: "",
        };
    } catch (err) {
        try {
            await deletePod(podName);
        } catch {}

        return {
            output: "",
            error: err instanceof Error ? err.message : String(err),
        };
    }
}