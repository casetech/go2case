// go2case-test: deploy images that passed DEV to TEST, check every page and API,
// and mark them "tested" so go2case-prod can release them. Nothing is rebuilt here.
pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }

  environment {
    ENV_NAME = 'test'
    WEB_PORT = '8082'
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }

    stage('Pick images') {
      steps {
        script {
          def tag = (params.IMAGE_TAG ?: '').trim()
          if (!tag) {
            // Blank means "the latest successful dev build".
            tag = sh(
              script: 'docker image inspect -f \'{{ index .Config.Labels "go2case.tag" }}\' go2case-backend:dev 2>/dev/null || true',
              returnStdout: true
            ).trim()
          }
          if (!tag) {
            error('No image tag given and no dev build found. Run go2case-dev first.')
          }
          env.IMAGE_TAG = tag
          currentBuild.displayName = "#${env.BUILD_NUMBER} ${tag}"
        }
      }
    }

    stage('Deploy to TEST') {
      steps {
        withCredentials([
          string(credentialsId: 'go2case-test-db-password', variable: 'POSTGRES_PASSWORD'),
          string(credentialsId: 'go2case-test-jwt-secret', variable: 'JWT_SECRET')
        ]) {
          sh 'bash jenkins/scripts/deploy.sh $ENV_NAME $IMAGE_TAG $WEB_PORT'
        }
      }
    }

    stage('End-to-end checks') {
      steps {
        sh 'bash jenkins/scripts/smoke.sh $ENV_NAME full'
      }
    }

    stage('Mark as tested') {
      steps {
        sh '''
          docker tag go2case-backend:$IMAGE_TAG go2case-backend:tested
          docker tag go2case-frontend:$IMAGE_TAG go2case-frontend:tested
        '''
      }
    }
  }

  post {
    success {
      echo "TEST passed for ${env.IMAGE_TAG} (http://localhost:${env.WEB_PORT}). Run go2case-prod to release it."
    }
  }
}
