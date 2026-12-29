import {solveContactHistoryKernel} from '../src/iso3d/solvers/engine/frame/contactHistory.js';
import {createPrecisionReferenceEngine} from '../src/iso3d/precision-solvers/precisionReferenceEngine.js';
import {runNetworkSolverJob} from '../pipetools/js/network3d/networkSolveJob.js';
import {c32Tests} from '../tests/fixtures/contact-work-c32-tests.mjs';
const precision=createPrecisionReferenceEngine();
c32Tests('PTS-common',solveContactHistoryKernel);
c32Tests('PTS-precision',input=>precision.runSolver('contact-history',input));
c32Tests('PTS-network',payload=>runNetworkSolverJob({method:'contact-history',payload}));
