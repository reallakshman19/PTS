import {solveContactHistoryKernel} from '../src/iso3d/solvers/engine/frame/contactHistory.js';
import {createPrecisionReferenceEngine} from '../src/iso3d/precision-solvers/precisionReferenceEngine.js';
import {runNetworkSolverJob} from '../pipetools/js/network3d/networkSolveJob.js';
import {c37Tests} from './fixtures/contact-vector-c37-tests.mjs';
const precision=createPrecisionReferenceEngine();
c37Tests('PTS-common',solveContactHistoryKernel);
c37Tests('PTS-precision',input=>precision.runSolver('contact-history',input));
c37Tests('PTS-network',payload=>runNetworkSolverJob({method:'contact-history',payload}));
