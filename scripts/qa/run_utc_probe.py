# -*- coding: utf-8 -*-
"""Compiles and runs BugT409UtcProbe under JVM timezone Asia/Ho_Chi_Minh."""

import os
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
M2 = os.path.join(os.path.expanduser("~"), ".m2", "repository")
NEEDED_PREFIXES = (
    "spring-jdbc-",
    "spring-tx-",
    "spring-core-",
    "spring-beans-",
    "spring-context-",
    "spring-web-",
    "spring-security-core-",
    "spring-data-commons-",
    "spring-data-jpa-",
    "jakarta.persistence-api-",
    "jakarta.validation-api-",
    "jakarta.servlet-api-",
    "commons-logging-",
    "micrometer-commons-",
    "slf4j-api-",
)


def collect_jars():
    jars = []
    for root, _dirs, files in os.walk(M2):
        for fn in files:
            if fn.endswith(".jar") and not fn.endswith(("-sources.jar", "-javadoc.jar")):
                if fn.startswith(NEEDED_PREFIXES):
                    jars.append(os.path.join(root, fn))
    return jars


def main():
    classes_dir = os.path.join(ROOT, "target", "classes")
    if not os.path.isdir(classes_dir):
        print("MISSING_TARGET_CLASSES", file=sys.stderr)
        sys.exit(2)
    jars = collect_jars()
    cp = "target/classes" + os.pathsep + os.pathsep.join(jars)
    probe_out = os.path.join(ROOT, "target", "qa-probe")
    os.makedirs(probe_out, exist_ok=True)

    subprocess.run(
        ["javac", "-cp", cp, "-d", "target/qa-probe", "scripts/qa/BugT409UtcProbe.java"],
        cwd=ROOT,
        check=True,
    )
    out = subprocess.check_output(
        ["java", "-Duser.timezone=Asia/Ho_Chi_Minh", "-cp", "target/qa-probe" + os.pathsep + cp, "BugT409UtcProbe"],
        cwd=ROOT,
        text=True,
    )
    print(out.strip())


if __name__ == "__main__":
    main()
