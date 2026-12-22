
pipeline {
    agent {
        label 'utbridora-windows'
    }
    options {
        skipDefaultCheckout(true)
    }

    stages {
        stage('Checkout GitHub') {
            steps {
                deleteDir()
                checkout scm
            }
        }

        stage('Check Environment') {
            steps {
                bat 'java -version'
                bat 'call mvnw.cmd -v'
                bat 'node -v'
                bat 'call npm.cmd -v'
            }
        }

        stage('Backend - Build and Test') {
            steps {
                catchError(
                    buildResult: 'FAILURE',
                    stageResult: 'FAILURE',
                    catchInterruptions: false
                ) {
                    echo 'START BACKEND BUILD'

                    bat 'call mvnw.cmd clean compile'

                    echo 'START BACKEND UNIT TEST'

                    bat 'call mvnw.cmd test'

                    bat 'if not exist "target\\surefire-reports\\TEST-*.xml" exit /b 1'

                    echo 'START BACKEND PACKAGE'

                    bat 'call mvnw.cmd package -DskipTests'

                    echo 'BACKEND BUILD AND TEST SUCCESS'
                }
            }
        }

        stage('Frontend - Build and Test') {
            steps {
                catchError(
                    buildResult: 'FAILURE',
                    stageResult: 'FAILURE',
                    catchInterruptions: false
                ) {
                    dir('web-demo') {
                        echo 'INSTALL FRONTEND DEPENDENCIES'

                        bat 'call npm.cmd ci --include=dev'

                        echo 'START FRONTEND UNIT TEST'

                        withEnv([
                            'PLAYWRIGHT_JUNIT_OUTPUT_NAME=test-results/junit.xml'
                        ]) {
                            bat 'call npm.cmd run test:unit -- --reporter=list,junit'
                        }

                        bat 'if not exist "test-results\\junit.xml" exit /b 1'

                        echo 'START FRONTEND BUILD'

                        bat 'call npm.cmd run build'

                        echo 'FRONTEND BUILD AND TEST SUCCESS'
                    }
                }
            }
        }
    }
    post {
        always {
            junit allowEmptyResults: true,
                  testResults: 'target/surefire-reports/*.xml,web-demo/test-results/junit.xml'
        }

        success {
            echo 'UTBridora BACKEND AND FRONTEND BUILD SUCCESS'
        }

        unsuccessful {
            echo 'UTBridora BUILD OR TEST FAILED'
            echo 'Review Console Output and Test Results.'
            echo 'Jira Bug creation is disabled pending defect verification.'
        }

        cleanup {
            jiraSendBuildInfo site: 'ut-team-mwffa3g4.atlassian.net'
        }
    }
}