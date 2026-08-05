import { exec } from "child_process";

exec("dir", (error, stdout, stderr) => {
    console.log(error);
    console.log(stdout);
    console.log(stderr);
});