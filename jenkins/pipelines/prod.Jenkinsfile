// go2case-prod: release a tested build to PROD after a person approves it,
// or roll back to the release that was live before the current one.
pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
  }

  environment {
    ENV_NAME = 'prod'
    WEB_PORT = '8083'
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }

    stage('Pick release') {
      steps {
        script {
          def given = (params.IMAGE_TAG ?: '').trim()
          def source = params.ROLLBACK ? 'prod-previous' : (given ?: 'tested')
          def tagOf = { String ref ->
            sh(
              script: "docker image inspect -f '{{ index .Config.Labels \"go2case.tag\" }}' go2case-backend:${ref} 2>/dev/null || true",
              returnStdout: true
            ).trim()
          }
          def release = tagOf(source)
          if (!release) {
            error(params.ROLLBACK
              ? 'Nothing to roll back to: no previous PROD release exists yet.'
              : "No image go2case-backend:${source}. Run go2case-test first (or check the tag).")
          }
          if (!params.ROLLBACK && source != 'tested' && release != tagOf('tested')) {
            echo "WARNING: ${release} is not the build that last passed go2case-test."
          }
          env.RELEASE = release
          env.CURRENT = tagOf('prod')
          currentBuild.displayName = "#${env.BUILD_NUMBER} ${params.ROLLBACK ? 'rollback to ' : ''}${release}"
        }
      }
    }

    stage('Approval') {
      steps {
        timeout(time: 1, unit: 'HOURS') {
          input(
            message: "${params.ROLLBACK ? 'Roll back' : 'Release'} PROD to ${env.RELEASE}?" +
                     (env.CURRENT ? " (currently ${env.CURRENT})" : ' (first release)'),
            ok: params.ROLLBACK ? 'Roll back' : 'Release to PROD'
          )
        }
      }
    }

    stage('Deploy to PROD') {
      steps {
        withCredentials([
          string(credentialsId: 'go2case-prod-db-password', variable: 'POSTGRES_PASSWORD'),
          string(credentialsId: 'go2case-prod-jwt-secret', variable: 'JWT_SECRET')
        ]) {
          sh 'bash jenkins/scripts/deploy.sh $ENV_NAME $RELEASE $WEB_PORT'
        }
      }
    }

    stage('Smoke test PROD') {
      steps {
        sh 'bash jenkins/scripts/smoke.sh $ENV_NAME'
      }
    }

    stage('Record release') {
      steps {
        sh '''
          # Keep what was live before as "prod-previous" so it can be rolled back to.
          if [ -n "$CURRENT" ] && [ "$CURRENT" != "$RELEASE" ]; then
            docker tag go2case-backend:$CURRENT go2case-backend:prod-previous
            docker tag go2case-frontend:$CURRENT go2case-frontend:prod-previous
          fi
          docker tag go2case-backend:$RELEASE go2case-backend:prod
          docker tag go2case-frontend:$RELEASE go2case-frontend:prod
        '''
      }
    }
  }

  post {
    success {
      echo "PROD is running ${env.RELEASE} at http://localhost:${env.WEB_PORT}"
    }
    failure {
      echo "PROD release failed. Run go2case-prod with ROLLBACK checked to restore the previous release."
    }
  }
}
